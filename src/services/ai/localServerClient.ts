export type LocalServerKind = 'ollama' | 'openai-compatible';

export interface LocalServerSettings {
  enabled: boolean;
  kind: LocalServerKind;
  baseUrl: string;
  modelName: string;
  apiKey: string;
  availableModels?: string[];
  includeThinking?: boolean;
}

export interface LocalServerProbeResult {
  ok: boolean;
  models: string[];
  detectedKind?: LocalServerKind;
  latencyMs?: number;
  message: string;
}

export interface LocalChatStreamStats {
  ttfbMs: number;
  totalMs: number;
  chunks: number;
  tokensPerSec: number;
}

export const ACTIVATE_LOCAL_SERVER_EVENT = 'localmind:activate-local-server';

/**
 * Turns a raw HTTP error body into an actionable message for the user.
 * Cloudflare/ngrok tunnel 5xx payloads (502/503/504) mean the origin server
 * behind the tunnel (Ollama/LM Studio on the PC) is down, overloaded, or the
 * tunnel URL is stale — NOT a bug in this app. 401/403 = API key/origin
 * blocked; 404 = wrong base URL path; 429 = rate limited.
 */
export function describeLocalServerHttpError(
  status: number,
  rawBody: string,
  baseUrl: string
): string {
  const host = (() => {
    try {
      return new URL(baseUrl).host;
    } catch {
      return baseUrl;
    }
  })();
  const body = rawBody.trim();
  const shortBody = body.length > 300 ? `${body.slice(0, 300)}…` : body;

  let title = '';
  let detail = '';
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const errObj = parsed?.error as Record<string, unknown> | undefined;
    title = typeof parsed?.title === 'string' ? parsed.title : '';
    detail =
      (typeof parsed?.detail === 'string' ? parsed.detail : '') ||
      (typeof errObj?.message === 'string' ? errObj.message : '') ||
      (typeof parsed?.message === 'string' ? parsed.message : '');
  } catch {
    // Non-JSON error body (plain text / HTML) — fall through to generic cases.
  }

  const platformContext = title ? ` (${title})` : '';
  // Context-window rejection (Ollama/llama.cpp: "request exceeds the
  // available context size", OpenAI: "maximum context length") — usually
  // HTTP 400, occasionally streamed mid-response. Detect by keywords so the
  // user gets the fix (bigger window / shorter prompt) instead of raw text.
  const combined = `${body} ${detail}`.toLowerCase();
  if (
    combined.includes('exceeds') ||
    combined.includes('context size') ||
    combined.includes('context length') ||
    combined.includes('context window') ||
    combined.includes('too many tokens')
  ) {
    return `Your prompt + attached documents exceed this model's context window (HTTP ${status}). Fix: 1) Settings → increase Model Context Window to 8192 or 16384. 2) Remove large KB attachments/@ sources or start a new chat to clear history. LocalMind now auto-trims older turns, but very large files still need a bigger window. Server said: ${(detail || shortBody).slice(0, 200)}`;
  }
  if (status === 401 || status === 403) {
    return `Server rejected the request (HTTP ${status})${platformContext}. Check the API key in Settings → AI Engine & Speed, and make sure this origin is allowed (Ollama: OLLAMA_ORIGINS="*").${detail ? ` Server said: ${detail.slice(0, 160)}` : ''}`;
  }
  if (status === 404) {
    return `Server not found at ${host} (HTTP 404). Check the Base URL in Settings → AI Engine & Speed — e.g. Ollama http://127.0.0.1:11434, LM Studio http://127.0.0.1:1234/v1.${detail ? ` Server said: ${detail.slice(0, 160)}` : ''}`;
  }
  if (status === 502 || status === 503 || status === 504) {
    const isTunnelHost =
      host.includes('trycloudflare.com') || host.includes('ngrok') || host.includes('loca.lt');
    return `The AI server behind ${host} is unreachable right now (HTTP ${status})${platformContext}. This is a gateway error — usually the tunnel is down or the origin is overloaded. Steps: 1) Make sure Ollama/LM Studio is running on the PC. 2) Restart the tunnel and paste the NEW URL if you use Cloudflare/ngrok. 3) Wait ~60s and retry. For same-PC use, prefer http://127.0.0.1:11434 (Ollama) or http://127.0.0.1:1234/v1 (LM Studio).${detail ? ` Server said: ${detail.slice(0, 160)}` : ''}${isTunnelHost ? '' : ''}`;
  }
  if (status === 429) {
    return `Rate limited by ${host} (HTTP 429). Wait a minute and retry, or switch to a local model.`;
  }
  return `API HTTP ${status}${platformContext} from ${host}${detail ? `: ${detail.slice(0, 200)}` : ''}${!detail && shortBody ? `: ${shortBody}` : ''}`;
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function resolveLocalServerEndpoint(
  rawBase: string,
  kind: LocalServerKind,
  route: 'models' | 'chat'
): string {
  const base = normalizeBaseUrl(rawBase);
  if (kind === 'ollama') {
    const clean = base.replace(/\/api$/i, '');
    return route === 'models' ? `${clean}/api/tags` : `${clean}/api/chat`;
  }
  // Handle OpenAI-compatible URLs that already include /v1, /openai/v1, or /openai
  const hasVersionedSuffix = /\/(v\d+(?:alpha|beta)?|openai)$/i.test(base);
  const suffix = route === 'models' ? 'models' : 'chat/completions';
  return hasVersionedSuffix ? `${base}/${suffix}` : `${base}/v1/${suffix}`;
}

/**
 * Tests connectivity to a fast native local AI server (Ollama on localhost:11434,
 * llama.cpp server, or LM Studio) so PCs without WebGPU (e.g., GT 210 + 16 GB RAM)
 * can get 25–60 tok/s native AVX2 inference whenever available.
 */
export async function testLocalServerConnection(
  settings: LocalServerSettings
): Promise<LocalServerProbeResult> {
  const base = normalizeBaseUrl(settings.baseUrl);
  if (!base) {
    return { ok: false, models: [], message: 'Enter a server URL first.' };
  }

  const headers: Record<string, string> = {};
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }

  const probeOnce = async (kind: LocalServerKind) => {
    const t0 = performance.now();
    const endpoint = resolveLocalServerEndpoint(base, kind, 'models');
    const res = await fetch(endpoint, {
      headers,
      cache: 'no-store',
      // Tunnel/cloud endpoints routinely need >7s for cold starts; measured
      // models latency on the user's tunnel was ~1.9s warm, chat TTFB ~3.8s.
      signal: AbortSignal.timeout(25000),
    });
    const latencyMs = Math.round(performance.now() - t0);
    return { res, latencyMs, kind };
  };

  try {
    let attempt = await probeOnce(settings.kind);
    // Auto-detect if user pasted an OpenAI-compatible URL while kind was 'ollama' or vice versa
    if (attempt.res.status === 404) {
      const altKind: LocalServerKind =
        settings.kind === 'ollama' ? 'openai-compatible' : 'ollama';
      const altAttempt = await probeOnce(altKind).catch(() => null);
      if (altAttempt && altAttempt.res.ok) {
        attempt = altAttempt;
      }
    }

    // Transient gateway 5xx (Cloudflare tunnel origin warming up / overloaded):
    // wait briefly and retry once instead of failing the probe immediately.
    if (!attempt.res.ok && (attempt.res.status === 502 || attempt.res.status === 503 || attempt.res.status === 504)) {
      await new Promise((resolve) => window.setTimeout(resolve, 3500));
      const retry = await probeOnce(attempt.kind).catch(() => null);
      if (retry) {
        attempt = retry;
      }
    }

    if (!attempt.res.ok) {
      const errBody = await attempt.res.text().catch(() => '');
      return {
        ok: false,
        models: [],
        latencyMs: attempt.latencyMs,
        message: describeLocalServerHttpError(attempt.res.status, errBody, base),
      };
    }

    const json = (await attempt.res.json()) as {
      models?: Array<{ name?: string; model?: string; id?: string }>;
      data?: Array<{ id?: string; name?: string }>;
    };

    const models =
      attempt.kind === 'ollama'
        ? (json.models ?? []).map((m) => m.name || m.model || m.id || '').filter(Boolean)
        : (json.data ?? json.models ?? []).map((d) => d.id || (d as { name?: string }).name || '').filter(Boolean);

    return {
      ok: true,
      models,
      detectedKind: attempt.kind,
      latencyMs: attempt.latencyMs,
      message:
        models.length > 0
          ? `Connected in ${attempt.latencyMs} ms! Found ${models.length} model(s): ${models.slice(0, 4).join(', ')}`
          : `Connected to server in ${attempt.latencyMs} ms.`,
    };
  } catch (err) {
    return {
      ok: false,
      models: [],
      message:
        err instanceof Error
          ? `${err.message}. For local Ollama/LM Studio, ensure CORS is enabled (e.g. OLLAMA_ORIGINS="*").`
          : String(err),
    };
  }
}

export interface StreamLocalChatParams {
  settings: LocalServerSettings;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature: number;
  maxTokens: number;
  /** Requested context window sent as Ollama `num_ctx` / OpenAI `context_length` hints. */
  contextSize?: number;
  signal?: AbortSignal;
  onToken: (accumulatedText: string) => void;
  onStats?: (stats: LocalChatStreamStats) => void;
}

interface ParsedChunkPayload {
  message?: { content?: string; thinking?: string };
  choices?: Array<{
    delta?: { content?: string; reasoning_content?: string; reasoning?: string };
    message?: { content?: string; reasoning_content?: string; reasoning?: string };
    text?: string;
  }>;
  error?: { message?: string } | string;
}

function extractChunkParts(
  parsed: ParsedChunkPayload,
  kind: LocalServerKind
): { content: string; thinking: string; errorMsg?: string } {
  if (parsed.error) {
    const errText =
      typeof parsed.error === 'string'
        ? parsed.error
        : parsed.error.message || JSON.stringify(parsed.error);
    return { content: '', thinking: '', errorMsg: errText };
  }
  if (kind === 'ollama') {
    return {
      content: parsed.message?.content ?? '',
      thinking: parsed.message?.thinking ?? '',
    };
  }
  const choice = parsed.choices?.[0];
  return {
    content: choice?.delta?.content ?? choice?.message?.content ?? choice?.text ?? '',
    thinking:
      choice?.delta?.reasoning_content ??
      choice?.delta?.reasoning ??
      choice?.message?.reasoning_content ??
      choice?.message?.reasoning ??
      '',
  };
}

/**
 * Streams chat completions from Ollama, LM Studio, or any OpenAI-compatible cloud API.
 * Supports SSE (`data: ...`), NDJSON (Ollama), trailing non-newline chunks, non-streaming JSON
 * fallbacks, and live thinking/reasoning tokens so models never appear frozen.
 */
export async function streamLocalServerChat({
  settings,
  messages,
  temperature,
  maxTokens,
  contextSize,
  signal,
  onToken,
  onStats,
}: StreamLocalChatParams): Promise<string> {
  const model = settings.modelName.trim() || 'qwen2.5:1.5b';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream, application/x-ndjson, application/json',
  };
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }

  const endpoint = resolveLocalServerEndpoint(settings.baseUrl, settings.kind, 'chat');
  const includeThinking = settings.includeThinking !== false;

  // Ollama enforces its server-side default (2048) unless num_ctx is sent,
  // which is what produced "request exceeds context size (2048)". Always
  // request at least the prompt + output budget, floored by the user setting.
  const ctxHint = Math.max(2048, contextSize ?? 4096);
  const body =
    settings.kind === 'ollama'
      ? {
          model,
          messages,
          stream: true,
          keep_alive: '15m',
          options: { temperature, num_predict: maxTokens, num_ctx: ctxHint },
        }
      : {
          model,
          messages,
          stream: true,
          temperature,
          max_tokens: maxTokens,
          context_length: ctxHint,
        };

  const startedAt = performance.now();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    cache: 'no-store',
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(describeLocalServerHttpError(res.status, errBody, settings.baseUrl));
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json') && !contentType.includes('ndjson')) {
    const json = (await res.json()) as ParsedChunkPayload;
    const parts = extractChunkParts(json, settings.kind);
    if (parts.errorMsg) throw new Error(parts.errorMsg);
    const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
    const reply =
      includeThinking && parts.thinking
        ? parts.content
          ? `<think>\n${parts.thinking.trim()}\n</think>\n\n${parts.content}`
          : `<think>\n${parts.thinking.trim()}\n</think>`
        : parts.content;
    onToken(reply);
    onStats?.({ ttfbMs: totalMs, totalMs, chunks: 1, tokensPerSec: 0 });
    return reply;
  }

  if (!res.body) {
    throw new Error('Server response did not include a readable body stream.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let answerText = '';
  let thinkingText = '';
  let firstTokenAt: number | null = null;
  let chunkCount = 0;

  const formatCombined = (closed = false) => {
    if (!thinkingText || !includeThinking) return answerText;
    const trimmedThinking = thinkingText.trim();
    if (!answerText) {
      return closed ? `<think>\n${trimmedThinking}\n</think>` : `<think>\n${trimmedThinking}`;
    }
    return `<think>\n${trimmedThinking}\n</think>\n\n${answerText}`;
  };

  const consumeLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line || line.startsWith(':')) return;

    const jsonStr = line.startsWith('data:') ? line.slice(5).trim() : line;
    if (!jsonStr || jsonStr === '[DONE]') return;

    let parsed: ParsedChunkPayload;
    try {
      parsed = JSON.parse(jsonStr) as ParsedChunkPayload;
    } catch {
      // Ignore partial JSON split across chunks
      return;
    }
    const parts = extractChunkParts(parsed, settings.kind);
    if (parts.errorMsg) {
      throw new Error(parts.errorMsg);
    }
    if (parts.thinking) {
      if (firstTokenAt === null) firstTokenAt = performance.now();
      thinkingText += parts.thinking;
      chunkCount += 1;
      onToken(formatCombined());
    }
    if (parts.content) {
      if (firstTokenAt === null) firstTokenAt = performance.now();
      answerText += parts.content;
      chunkCount += 1;
      onToken(formatCombined());
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      consumeLine(rawLine);
    }
  }

  // Flush decoder & any remaining final chunk lacking a trailing newline
  buffer += decoder.decode();
  if (buffer.trim()) {
    consumeLine(buffer);
  }

  const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
  const ttfbMs = firstTokenAt !== null ? Math.round(firstTokenAt - startedAt) : totalMs;
  const totalSec = Math.max(totalMs / 1000, 0.01);
  onStats?.({
    ttfbMs,
    totalMs,
    chunks: chunkCount,
    tokensPerSec: Number((chunkCount / totalSec).toFixed(1)),
  });

  const finalText = formatCombined(true);
  if (!answerText && thinkingText && includeThinking) {
    onToken(finalText);
  }
  return finalText;
}

/**
 * Quick 1-prompt latency benchmark for Settings verification.
 */
export async function pingLocalServerLatency(
  settings: LocalServerSettings
): Promise<{ ok: boolean; ttfbMs?: number; totalMs?: number; reply?: string; error?: string }> {
  try {
    // Discover a model the server actually offers first — pinging with a
    // stale configured name (e.g. qwen2.5:1.5b against a cloud catalog) is
    // the classic false-failure this fixes. Probe result also teaches the
    // caller which kind/model to persist.
    const probe = await testLocalServerConnection(settings);
    if (!probe.ok) {
      return { ok: false, error: probe.message };
    }
    const effective: LocalServerSettings = {
      ...settings,
      kind: probe.detectedKind ?? settings.kind,
      // Respect an explicitly configured model (even if the catalog probe
      // didn't echo it); only fall back to discovery when unset.
      modelName: settings.modelName.trim() || probe.models[0] || settings.modelName,
      availableModels: probe.models.length > 0 ? probe.models : settings.availableModels,
    };

    const attempt = () =>
      streamLocalServerChat({
        settings: effective,
        messages: [{ role: 'user', content: 'Reply with two words: Connection OK.' }],
        temperature: 0,
        maxTokens: 24,
        signal: AbortSignal.timeout(60000),
        onToken: () => {},
        onStats: (s) => {
          holder.stats = s;
        },
      });

    const holder: { stats?: LocalChatStreamStats } = {};
    let reply: string;
    try {
      reply = await attempt();
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      // One retry for transient tunnel/upstream failures.
      if (!/502|503|504|timed out|Timeout|fetch failed|network/i.test(msg)) {
        throw firstErr;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      reply = await attempt();
    }
    return {
      ok: true,
      ttfbMs: holder.stats?.ttfbMs,
      totalMs: holder.stats?.totalMs,
      reply: reply.trim(),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
