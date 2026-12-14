import { useState, type ReactNode } from 'react';
import { BookOpen, Check, ChevronDown, ChevronRight, Copy, Brain } from 'lucide-react';
import { separateThinkingFromResponse } from '@/core/runtime/thinkingParser';
import type { ChatCitation } from '@/services/db/database';
import { Chip } from '@/shared/ui/boardui/chip';
import { cx } from '@/utils/cx';

type Block =
  | { type: 'code'; lang: string; content: string }
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'quote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'paragraph'; text: string };

function parseMarkdownBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fence = line.trim().match(/^```([a-zA-Z0-9_-]*)$/);
    if (fence) {
      const lang = fence[1] || 'code';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing ```
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = Math.min(3, hMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: hMatch[2].trim() });
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'quote', lines: qLines });
      continue;
    }

    // Pipe table (header + separator + rows)
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (gather until blank line or structural delimiter)
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: pLines.join('\n') });
  }

  return blocks;
}

function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\[\d+\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const full = match[0];
    if (full.startsWith('**') && full.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx++} className="font-semibold text-text-primary">
          {full.slice(2, -2)}
        </strong>
      );
    } else if (full.startsWith('*') && full.endsWith('*')) {
      tokens.push(
        <em key={keyIdx++} className="italic">
          {full.slice(1, -1)}
        </em>
      );
    } else if (full.startsWith('`') && full.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx++}
          className="rounded-md border border-separator-border bg-background-primary-default px-1.5 py-0.5 font-mono text-[0.86em] text-accent-500"
        >
          {full.slice(1, -1)}
        </code>
      );
    } else if (match[2] && match[3]) {
      tokens.push(
        <a
          key={keyIdx++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-500 underline hover:opacity-80"
        >
          {match[2]}
        </a>
      );
    } else if (/^\[\d+\]$/.test(full)) {
      tokens.push(
        <span
          key={keyIdx++}
          className="mx-0.5 inline-flex items-center rounded bg-accent-500/15 px-1.5 py-0.5 text-caption-2-semibold text-accent-500"
        >
          {full}
        </span>
      );
    } else {
      tokens.push(full);
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function CodeBlock({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default">
      <div className="flex items-center justify-between border-b border-separator-border bg-background-secondary-default px-3 py-1.5">
        <span className="font-mono text-caption-2-semibold uppercase text-text-secondary">
          {lang}
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(content).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1400);
            });
          }}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-caption-2-semibold text-text-secondary hover:bg-background-primary-default hover:text-text-primary"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-500" />
              Copied
            </>
          ) : (
            <>
              <Copy className="size-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-caption-1-regular leading-relaxed text-text-primary">
        <code>{content}</code>
      </pre>
    </div>
  );
}

function hasUrduOrArabicScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export function FormattedMessage({
  content,
  citations,
}: {
  content: string;
  citations?: ChatCitation[];
}) {
  const [showSources, setShowSources] = useState(false);
  const { thinking, answer, isThinkingStreaming } = separateThinkingFromResponse(content);
  const blocks = parseMarkdownBlocks(answer);
  const isUrduAnswer = hasUrduOrArabicScript(answer);
  const isUrduThinking = thinking ? hasUrduOrArabicScript(thinking) : false;

  return (
    <div className="space-y-2.5 text-body-regular leading-relaxed text-text-primary">
      {/* ChatGPT Style Collapsible Reasoning/Thinking Disclosure - Separated from Response */}
      {thinking && (
        <details className="group w-full">
          <summary
            className="inline-flex items-center gap-1.5 rounded-lg bg-background-secondary-default px-2.5 py-1.5 text-caption-1-medium text-text-secondary transition hover:bg-background-secondary-hover hover:text-text-primary cursor-pointer list-none"
          >
            <Brain className={cx('size-3.5 text-accent-500', isThinkingStreaming && 'animate-pulse')} />
            <span>{isThinkingStreaming ? 'Thinking…' : 'Thought process'}</span>
            <ChevronRight className="size-3.5 opacity-75 transition-transform group-open:rotate-90" />
          </summary>
          <div
            dir={isUrduThinking ? 'rtl' : 'ltr'}
            lang={isUrduThinking ? 'ur' : undefined}
            className={cx(
              'mt-2 border-s-2 border-accent-500/35 ps-3 py-2 text-caption-1-regular whitespace-pre-wrap break-words text-text-secondary animate-in fade-in slide-in-from-top-1 duration-150',
              isUrduThinking && 'font-urdu text-right leading-[2.05]'
            )}
          >
            {thinking}
          </div>
        </details>
      )}

      {/* Clean Separated Assistant Response */}
      {answer && (
        <div
          lang={isUrduAnswer ? 'ur' : undefined}
          className={cx(
            'space-y-2 text-body-regular leading-relaxed text-text-primary',
            isUrduAnswer && 'font-urdu leading-[2.05]'
          )}
        >
          {blocks.map((b, idx) => {
        if (b.type === 'code') {
          return <CodeBlock key={idx} lang={b.lang} content={b.content} />;
        }
        if (b.type === 'heading') {
          const rtl = hasUrduOrArabicScript(b.text);
          return (
            <div
              key={idx}
              lang={rtl ? 'ur' : undefined}
              dir={rtl ? 'rtl' : 'auto'}
              className={cx(
                'font-semibold text-text-primary pt-1',
                rtl && 'font-urdu text-right leading-[2.05]',
                b.level === 1
                  ? 'text-title-2-semibold'
                  : b.level === 2
                    ? 'text-headline-semibold'
                    : 'text-body-semibold'
              )}
            >
              {renderInline(b.text)}
            </div>
          );
        }
        if (b.type === 'quote') {
          const rtl = b.lines.some(hasUrduOrArabicScript);
          return (
            <blockquote
              key={idx}
              lang={rtl ? 'ur' : undefined}
              dir={rtl ? 'rtl' : 'auto'}
              className={cx(
                'border-s-2 border-accent-500/70 bg-background-primary-default/60 px-3 py-1.5 text-body-2-regular text-text-secondary rounded-e-lg',
                rtl && 'font-urdu text-right leading-[2.05]'
              )}
            >
              {b.lines.map((l, j) => (
                <div key={j}>{renderInline(l)}</div>
              ))}
            </blockquote>
          );
        }
        if (b.type === 'ul') {
          const rtl = b.items.some(hasUrduOrArabicScript);
          return (
            <ul
              key={idx}
              lang={rtl ? 'ur' : undefined}
              dir={rtl ? 'rtl' : 'auto'}
              className={cx(
                'list-disc space-y-1 ps-5',
                rtl && 'font-urdu text-right leading-[2.05]'
              )}
            >
              {b.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (b.type === 'ol') {
          const rtl = b.items.some(hasUrduOrArabicScript);
          return (
            <ol
              key={idx}
              lang={rtl ? 'ur' : undefined}
              dir={rtl ? 'rtl' : 'auto'}
              className={cx(
                'list-decimal space-y-1 ps-5',
                rtl && 'font-urdu text-right leading-[2.05]'
              )}
            >
              {b.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        if (b.type === 'table') {
          return (
            <div
              key={idx}
              className="my-2 overflow-x-auto rounded-xl border border-border-button-default"
            >
              <table className="w-full border-collapse text-left text-caption-1-regular">
                <thead>
                  <tr className="border-b border-separator-border bg-background-primary-default">
                    {b.headers.map((h, hi) => (
                      <th key={hi} className="px-3 py-2 font-semibold text-text-primary">
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr
                      key={ri}
                      className="border-b border-separator-border/60 last:border-none hover:bg-background-primary-default/50"
                    >
                      {r.map((cell, ci) => (
                        <td key={ci} className="px-3 py-1.5 text-text-secondary">
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        const rtlPara = hasUrduOrArabicScript(b.text);
        return (
          <p
            key={idx}
            lang={rtlPara ? 'ur' : undefined}
            dir={rtlPara ? 'rtl' : 'auto'}
            className={cx(
              'whitespace-pre-wrap break-words',
              rtlPara && 'font-urdu text-right leading-[2.05]'
            )}
          >
            {renderInline(b.text)}
          </p>
        );
      })}
        </div>
      )}

      {/* NotebookLM-Style Grounded Citations Drawer */}
      {citations && citations.length > 0 && (
        <div className="mt-2.5 border-t border-separator-border/70 pt-2">
          <button
            type="button"
            onClick={() => setShowSources((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-button-default bg-background-primary-default px-2.5 py-1 text-caption-2-semibold text-text-secondary hover:border-accent-500/50 hover:text-text-primary"
          >
            <BookOpen className="size-3.5 text-accent-500" />
            <span>Sources Referenced ({citations.length})</span>
            {showSources ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>

          {showSources && (
            <div className="mt-2 grid grid-cols-1 gap-1.5">
              {citations.map((cit, ci) => (
                <div
                  key={`${cit.title}-${ci}`}
                  className="rounded-xl border border-separator-border bg-background-primary-default p-2.5 text-caption-1-regular"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Chip
                      variant="caption"
                      color={
                        cit.sourceType === 'catalog'
                          ? 'purple'
                          : cit.sourceType === 'attachment'
                            ? 'cyan'
                            : 'blue'
                      }
                    >
                      [{ci + 1}] {cit.sourceType === 'catalog' ? 'ERP' : cit.sourceType === 'attachment' ? 'File' : 'KB'}
                    </Chip>
                    <strong className="text-caption-1-semibold text-text-primary">
                      {cit.title}
                    </strong>
                    {typeof cit.chunkIndex === 'number' && (
                      <span className="text-caption-2-regular text-text-tertiary">
                        Section #{cit.chunkIndex + 1}
                      </span>
                    )}
                  </div>
                  <p dir="auto" className="mt-1 line-clamp-3 text-caption-2-regular text-text-secondary">
                    {cit.excerpt}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
