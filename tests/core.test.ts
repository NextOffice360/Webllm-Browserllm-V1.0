import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  evaluateSafeArithmetic,
  routeDeterministicIntent,
} from '../src/core/runtime/intentRouter.ts';
import {
  computeContextBudget,
  estimateTokens,
  trimMessagesToContext,
} from '../src/core/runtime/contextBudget.ts';
import {
  describeLocalServerHttpError,
  pingLocalServerLatency,
  resolveLocalServerEndpoint,
  streamLocalServerChat,
  testLocalServerConnection,
} from '../src/services/ai/localServerClient.ts';
import {
  containsDevanagari,
  splitSpeechChunks,
  stripMarkdownForSpeech,
  transliterateDevanagariToUrdu,
  urduToRomanForEnglishTts,
} from '../src/services/media/voice.ts';
import { separateThinkingFromResponse } from '../src/core/runtime/thinkingParser.ts';

test('evaluateSafeArithmetic handles valid math and rejects code injection', () => {
  assert.equal(evaluateSafeArithmetic('24 * 18 + 10'), 442);
  assert.equal(evaluateSafeArithmetic('(1,450 * 0.15) / 2'), 108.75);
  assert.equal(evaluateSafeArithmetic('100 / 0'), null);
  assert.equal(evaluateSafeArithmetic('process.exit(1)'), null);
  assert.equal(evaluateSafeArithmetic('alert(1) + 2'), null);
});

test('routeDeterministicIntent resolves fast-path queries without waking LLM', async () => {
  const mathRes = await routeDeterministicIntent('= 1500 * 0.12');
  assert.equal(mathRes.handled, true);
  assert.equal(mathRes.category, 'math');
  assert.ok(mathRes.reply?.includes('180'));

  const timeRes = await routeDeterministicIntent('/time');
  assert.equal(timeRes.handled, true);
  assert.equal(timeRes.category, 'datetime');

  const kbRes = await routeDeterministicIntent('/kb', {
    listKnowledgeDocs: async () => [
      { title: 'Warranty Policy.pdf', fileType: 'PDF', chunkCount: 4 },
    ],
  });
  assert.equal(kbRes.handled, true);
  assert.equal(kbRes.category, 'kb-inventory');
  assert.ok(kbRes.reply?.includes('Warranty Policy.pdf'));

  const skuRes = await routeDeterministicIntent('/sku scanner', {
    searchCatalogProducts: async () => [
      { sku: 'SCN-99', name: 'Bluetooth Scanner', category: 'Hardware', price: 185, stock: 12 },
    ],
  });
  assert.equal(skuRes.handled, true);
  assert.equal(skuRes.category, 'erp-lookup');
  assert.ok(skuRes.reply?.includes('SCN-99'));

  const llmRes = await routeDeterministicIntent('Write a 3-sentence onboarding note for a new hire');
  assert.equal(llmRes.handled, false);
  assert.equal(llmRes.category, 'llm');
});

test('computeContextBudget tracks token buckets accurately', () => {
  assert.ok(estimateTokens('Hello world') > 0);
  assert.ok(estimateTokens('اردو ٹیکسٹ') >= estimateTokens('urdu'));

  const budget = computeContextBudget({
    systemText: 'You are a helpful enterprise assistant.',
    pinnedSourcesText: 'Contract terms section 4.',
    ragText: 'SKU-100 Jacket $120',
    attachmentsText: '',
    historyText: 'Hi\nHello!',
    currentPromptText: 'Summarize contract terms',
    reservedOutputTokens: 256,
    maxContextTokens: 2048,
  });

  assert.equal(budget.maxTokens, 2048);
  assert.ok(budget.usedTokens >= 256);
  assert.equal(budget.buckets.length, 5);
  assert.ok(budget.usedPercent > 0 && budget.usedPercent <= 100);
});

test('resolveLocalServerEndpoint avoids double /v1 or /api suffixes', () => {
  assert.equal(
    resolveLocalServerEndpoint('https://api.groq.com/openai/v1/', 'openai-compatible', 'chat'),
    'https://api.groq.com/openai/v1/chat/completions'
  );
  assert.equal(
    resolveLocalServerEndpoint('http://127.0.0.1:1234', 'openai-compatible', 'models'),
    'http://127.0.0.1:1234/v1/models'
  );
  assert.equal(
    resolveLocalServerEndpoint('http://127.0.0.1:11434/', 'ollama', 'chat'),
    'http://127.0.0.1:11434/api/chat'
  );
});

test('localServerClient streams SSE, reasoning_content, NDJSON & non-stream JSON cleanly', async () => {
  const srv = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'fast-cloud-70b' }] }));
      return;
    }
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const parsed = JSON.parse(body || '{}');
        if (parsed.model === 'json-mode') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ choices: [{ message: { content: 'JSON OK' } }] }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: 'Step 1. ' } }] })}\r\n\r\n`);
        res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Fast stream OK' } }] })}`);
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
  const addr = srv.address();
  assert.ok(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}/v1`;

  try {
    const probe = await testLocalServerConnection({
      enabled: true,
      kind: 'ollama', // Intentionally mismatched to verify 404 auto-detect -> openai-compatible!
      baseUrl,
      modelName: '',
      apiKey: '',
    });
    assert.equal(probe.ok, true);
    assert.equal(probe.detectedKind, 'openai-compatible');
    assert.deepEqual(probe.models, ['fast-cloud-70b']);

    let statsObserved = false;
    const streamed = await streamLocalServerChat({
      settings: {
        enabled: true,
        kind: 'openai-compatible',
        baseUrl,
        modelName: 'fast-cloud-70b',
        apiKey: '',
        includeThinking: true,
      },
      messages: [{ role: 'user', content: 'hi' }],
      temperature: 0.2,
      maxTokens: 32,
      onToken: () => {},
      onStats: () => {
        statsObserved = true;
      },
    });
    assert.equal(statsObserved, true);
    assert.ok(streamed.includes('Step 1.'));
    assert.ok(streamed.includes('Fast stream OK'));

    const ping = await pingLocalServerLatency({
      enabled: true,
      kind: 'openai-compatible',
      baseUrl,
      modelName: 'json-mode',
      apiKey: '',
    });
    assert.equal(ping.ok, true);
    assert.equal(ping.reply, 'JSON OK');
  } finally {
    srv.close();
  }
});

test('Urdu voice normalizer detects and converts Devanagari script to Pakistani Urdu script', () => {
  assert.equal(containsDevanagari('आप कैसे हैं'), true);
  assert.equal(containsDevanagari('آپ کیسے ہیں'), false);
  const converted = transliterateDevanagariToUrdu('आप आज कैसे हैं और मेरा नाम अहमद है');
  assert.equal(containsDevanagari(converted), false);
  assert.match(converted, /[\u0600-\u06FF]/);
  assert.equal(transliterateDevanagariToUrdu('پاکستان زندہ باد'), 'پاکستان زندہ باد');
});

test('TTS speech extractor strips [Thinking]/<think>, chunks long Urdu text & converts fallback', () => {
  const dirty = '[Thinking]\nInternal chain of thought\n\n<think>hidden</think>**السلام علیکم!** [Source: doc.pdf] آپ کیسے ہیں؟';
  const cleaned = stripMarkdownForSpeech(dirty);
  assert.equal(cleaned.includes('Internal chain of thought'), false);
  assert.equal(cleaned.includes('hidden'), false);
  assert.equal(cleaned.includes('Source: doc.pdf'), false);
  assert.ok(cleaned.includes('السلام علیکم'));
  assert.ok(cleaned.includes('آپ کیسے ہیں'));

  const longUrdu = 'یہ ایک طویل اردو جواب ہے جو کئی جملوں پر مشتمل ہے۔ '.repeat(6);
  const chunks = splitSpeechChunks(longUrdu, 120);
  assert.ok(chunks.length >= 2);
  for (const ch of chunks) {
    assert.ok(ch.length <= 120);
  }

  const roman = urduToRomanForEnglishTts('السلام علیکم آپ کیسے ہیں');
  assert.ok(roman.length > 5);
  assert.equal(/[\u0600-\u06FF]/.test(roman), false);
});

test('separateThinkingFromResponse separates <think>, legacy <details>, and orphan tags from answer', () => {
  const withThink = '<think>\nUser asked about identity.\n</think>\n\nمیں ایک مقامی اے آئی اسسٹنٹ ہوں۔';
  const parsedThink = separateThinkingFromResponse(withThink);
  assert.equal(parsedThink.thinking, 'User asked about identity.');
  assert.equal(parsedThink.answer, 'میں ایک مقامی اے آئی اسسٹنٹ ہوں۔');
  assert.equal(parsedThink.isThinkingStreaming, false);

  const legacyDetails =
    '<details>\n<summary>Model reasoning</summary>\n\nThe user is asking in Urdu.\n\n</details>\n\nمیرا نام لوکل مائنڈ ہے۔';
  const parsedLegacy = separateThinkingFromResponse(legacyDetails);
  assert.equal(parsedLegacy.thinking, 'The user is asking in Urdu.');
  assert.equal(parsedLegacy.answer, 'میرا نام لوکل مائنڈ ہے۔');
  assert.equal(parsedLegacy.answer.includes('</details>'), false);

  const streamingOpen = '<think>\nAnalyzing Urdu prompt';
  const parsedStreaming = separateThinkingFromResponse(streamingOpen);
  assert.equal(parsedStreaming.thinking, 'Analyzing Urdu prompt');
  assert.equal(parsedStreaming.answer, '');
  assert.equal(parsedStreaming.isThinkingStreaming, true);
});

test('trimMessagesToContext fits oversized prompts into a 2048 window (Ollama default)', () => {
  const hugeSystem = `You are an expert assistant.\n\n${'Catalog context line with SKU pricing details. '.repeat(400)}`;
  const msgs = [
    { role: 'system' as const, content: hugeSystem },
    { role: 'user' as const, content: 'Summarize the catalog' },
    { role: 'assistant' as const, content: 'Here is the summary.' },
    { role: 'user' as const, content: 'اب اردو میں خلاصہ بتائیں' },
  ];
  const trimmed = trimMessagesToContext(msgs, 2048, 256);
  const total = trimmed.reduce((s, m) => s + estimateTokens(m.content) + 4, 0);
  assert.ok(total <= 2048 - 256, `expected <= ${2048 - 256} tokens, got ${total}`);
  // Latest user turn and a system prompt always survive trimming.
  assert.equal(trimmed[trimmed.length - 1].content, 'اب اردو میں خلاصہ بتائیں');
  assert.equal(trimmed[0].role, 'system');
  assert.ok(trimmed[0].content.length < hugeSystem.length);

  // Small conversations pass through untouched.
  const small = [
    { role: 'system' as const, content: 'Be helpful.' },
    { role: 'user' as const, content: 'Hi' },
  ];
  assert.deepEqual(trimMessagesToContext(small, 2048, 256), small);
});

test('describeLocalServerHttpError explains context overflow, 502 tunnel and 401 key errors', () => {
  const ctx = describeLocalServerHttpError(
    400,
    '{"error":{"message":"request (2119 tokens) exceeds the available context size (2048 tokens), try increasing it"}}',
    'http://127.0.0.1:11434'
  );
  assert.match(ctx, /context window/i);
  assert.match(ctx, /8192|16384/);

  const gw = describeLocalServerHttpError(
    502,
    '{"title":"Error 502: Bad gateway","detail":"origin overloaded"}',
    'https://discusses-tennis-observed-throws.trycloudflare.com'
  );
  assert.match(gw, /unreachable|tunnel/i);
  assert.match(gw, /127\.0\.0\.1/);

  const auth = describeLocalServerHttpError(401, '{"error":{"message":"invalid api key"}}', 'https://api.example.com');
  assert.match(auth, /API key|OLLAMA_ORIGINS/);
});
