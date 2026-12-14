import type { IntentRouteDecision } from '@/core/schemas';

/**
 * Pure safe recursive-descent arithmetic evaluator (no eval / Function).
 * Supports +, -, *, /, %, parentheses, decimals, and unary signs.
 */
export function evaluateSafeArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/,/g, '').trim();
  if (!cleaned || !/^[0-9+\-*/().%\s]+$/.test(cleaned)) {
    return null;
  }

  let pos = 0;
  const skipWs = () => {
    while (pos < cleaned.length && /\s/.test(cleaned[pos])) pos += 1;
  };

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (true) {
      skipWs();
      const ch = cleaned[pos];
      if (ch === '+' || ch === '-') {
        pos += 1;
        const right = parseTerm();
        if (right === null) return null;
        left = ch === '+' ? left + right : left - right;
      } else {
        return left;
      }
    }
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;
    while (true) {
      skipWs();
      const ch = cleaned[pos];
      if (ch === '*' || ch === '/' || ch === '%') {
        pos += 1;
        const right = parseFactor();
        if (right === null) return null;
        if (ch === '*') left = left * right;
        else if (ch === '/') {
          if (right === 0) return null;
          left = left / right;
        } else {
          if (right === 0) return null;
          left = left % right;
        }
      } else {
        return left;
      }
    }
  };

  const parseFactor = (): number | null => {
    skipWs();
    const ch = cleaned[pos];
    if (ch === '+') {
      pos += 1;
      return parseFactor();
    }
    if (ch === '-') {
      pos += 1;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (ch === '(') {
      pos += 1;
      const inner = parseExpr();
      skipWs();
      if (cleaned[pos] !== ')') return null;
      pos += 1;
      return inner;
    }
    const start = pos;
    let seenDigit = false;
    let seenDot = false;
    while (pos < cleaned.length) {
      const c = cleaned[pos];
      if (c >= '0' && c <= '9') {
        seenDigit = true;
        pos += 1;
      } else if (c === '.' && !seenDot) {
        seenDot = true;
        pos += 1;
      } else {
        break;
      }
    }
    if (!seenDigit) return null;
    const num = Number(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpr();
  skipWs();
  if (result === null || pos !== cleaned.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

export interface DeterministicContextProvider {
  listKnowledgeDocs?: () => Promise<Array<{ title: string; fileType: string; chunkCount: number }>>;
  searchCatalogProducts?: (
    query: string
  ) => Promise<Array<{ sku: string; name: string; price: number; stock: number; category: string }>>;
}

/**
 * Intelligent Fast-Path Router: resolves deterministic math, clock,
 * slash-commands, KB inventory listings, and direct SKU/stock lookups in <15ms
 * so ordinary CPUs/GPUs don't burn seconds running LLM inference unnecessarily.
 */
export async function routeDeterministicIntent(
  rawPrompt: string,
  provider?: DeterministicContextProvider
): Promise<IntentRouteDecision> {
  const t0 = performance.now();
  const text = rawPrompt.trim();
  const lower = text.toLowerCase();

  // 1. Help slash command
  if (lower === '/help' || lower === '/commands') {
    return {
      handled: true,
      category: 'slash-command',
      summaryLabel: 'Instant Command Router',
      latencyMs: Math.round(performance.now() - t0),
      reply: [
        '### LocalMind Fast-Path Commands',
        '',
        '- `/math 1450 * 0.18` — Instant local calculation (zero LLM delay)',
        '- `/time` — Show local system date & time',
        '- `/kb` — List indexed documents in your offline Knowledge Base',
        '- `/sku <keyword>` — Query ERP inventory SKUs, prices & stock directly',
        '- `@document` — Reference & cite a Knowledge Base source in your prompt',
        '- `⌘K` / `Ctrl+K` — Open Command Palette anywhere',
      ].join('\n'),
    };
  }

  // 2. Date & Time fast-path
  if (
    lower === '/time' ||
    /^(what\s+time\s+is\s+it|current\s+time|today'?s?\s+date|what\s+date\s+is\s+today)\??$/i.test(text)
  ) {
    const now = new Date();
    return {
      handled: true,
      category: 'datetime',
      summaryLabel: 'System Clock Fast-Path',
      latencyMs: Math.round(performance.now() - t0),
      reply: `**Local Time:** ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}  \n**Date:** ${now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`,
    };
  }

  // 3. Explicit /math or pure arithmetic expression (e.g., "= 25 * 4" or "calculate 1200 / 12")
  const mathMatch =
    lower.startsWith('/math ')
      ? text.slice(6)
      : /^(?:=|calc(?:ulate)?\s+)?([0-9+\-*/().%\s]+)$/i.test(text)
        ? text.replace(/^(?:=|calc(?:ulate)?\s+)/i, '')
        : null;
  if (mathMatch && /[+\-*/%]/.test(mathMatch)) {
    const computed = evaluateSafeArithmetic(mathMatch);
    if (computed !== null) {
      const formatted = Number.isInteger(computed)
        ? computed.toLocaleString()
        : Number(computed.toFixed(6)).toString();
      return {
        handled: true,
        category: 'math',
        summaryLabel: 'Instant Math Engine',
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        reply: `**Calculation Result**\n\n- Expression: \`${mathMatch.trim()}\`\n- Value: **${formatted}**`,
      };
    }
  }

  // 4. Direct Knowledge Base inventory check
  if (
    provider?.listKnowledgeDocs &&
    (lower === '/kb' ||
      /^(list|show)\s+(all\s+)?(my\s+)?(kb|knowledge\s*base|documents?|docs)\??$/i.test(text))
  ) {
    const docs = await provider.listKnowledgeDocs();
    const ms = Math.max(1, Math.round(performance.now() - t0));
    if (docs.length === 0) {
      return {
        handled: true,
        category: 'kb-inventory',
        summaryLabel: 'Direct IndexedDB KB Lookup',
        latencyMs: ms,
        reply:
          'Your local Knowledge Base is currently empty. Open **Docs & OCR** to upload PDF, Word, Excel, or scanned Urdu/English images.',
      };
    }
    const rows = docs
      .slice(0, 15)
      .map((d) => `| ${d.title} | ${d.fileType} | ${d.chunkCount} |`)
      .join('\n');
    return {
      handled: true,
      category: 'kb-inventory',
      summaryLabel: 'Direct IndexedDB KB Lookup',
      latencyMs: ms,
      reply: `### Knowledge Base Inventory (${docs.length} documents · ${ms} ms)\n\n| Document | Type | Chunks |\n| :--- | :--- | :--- |\n${rows}\n\n*Tip: Type \`@\` in chat to cite any of these sources directly.*`,
    };
  }

  // 5. Direct ERP Catalog / SKU lookup
  if (
    provider?.searchCatalogProducts &&
    (lower.startsWith('/sku ') ||
      /^(show|find|list)\s+(?:low\s+stock|all\s+)?(?:products?|inventory|skus?)$/i.test(text))
  ) {
    const query = lower.startsWith('/sku ') ? text.slice(5).trim() : text;
    const products = await provider.searchCatalogProducts(query);
    const ms = Math.max(1, Math.round(performance.now() - t0));
    if (products.length > 0) {
      const rows = products
        .slice(0, 10)
        .map(
          (p) =>
            `| \`${p.sku}\` | ${p.name} | ${p.category} | $${p.price.toFixed(2)} | ${p.stock} |`
        )
        .join('\n');
      return {
        handled: true,
        category: 'erp-lookup',
        summaryLabel: 'Direct ERP Catalog Query',
        latencyMs: ms,
        reply: `### ERP Catalog Match (${products.length} item${products.length === 1 ? '' : 's'} · ${ms} ms)\n\n| SKU | Product | Category | Price | Stock |\n| :--- | :--- | :--- | :--- | :--- |\n${rows}`,
      };
    }
  }

  return {
    handled: false,
    category: 'llm',
    latencyMs: Math.round(performance.now() - t0),
  };
}
