export interface SeparatedAssistantResponse {
  thinking: string | null;
  answer: string;
  isThinkingStreaming: boolean;
}

/**
 * Separates chain-of-thought reasoning blocks (<think>, legacy <details><summary>,
 * [Thinking] blocks, or streaming reasoning lines) from the final user-facing answer.
 * Designed so raw HTML tags like </details> never leak into rendered markdown.
 */
export function separateThinkingFromResponse(raw: string): SeparatedAssistantResponse {
  if (!raw) {
    return { thinking: null, answer: '', isThinkingStreaming: false };
  }

  let working = raw;
  const thinkingParts: string[] = [];
  let isThinkingStreaming = false;

  // 1. Complete <think>...</think> blocks
  working = working.replace(/<think>([\s\S]*?)<\/think>/gi, (_match, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed) thinkingParts.push(trimmed);
    return '';
  });

  // 2. Streaming unclosed <think>... block
  const unclosedThinkMatch = working.match(/<think>([\s\S]*)$/i);
  if (unclosedThinkMatch) {
    const trimmed = unclosedThinkMatch[1].trim();
    if (trimmed) thinkingParts.push(trimmed);
    working = working.slice(0, unclosedThinkMatch.index).trim();
    isThinkingStreaming = true;
  }

  // 3. Legacy <details><summary>...</summary>...</details> blocks (including unclosed)
  working = working.replace(
    /<details>\s*(?:<summary>[\s\S]*?<\/summary>)?([\s\S]*?)<\/details>/gi,
    (_match, inner: string) => {
      const trimmed = inner.trim();
      if (trimmed) thinkingParts.push(trimmed);
      return '';
    }
  );

  const unclosedDetailsMatch = working.match(
    /<details>\s*(?:<summary>[\s\S]*?<\/summary>)?([\s\S]*)$/i
  );
  if (unclosedDetailsMatch) {
    const trimmed = unclosedDetailsMatch[1].trim();
    if (trimmed) thinkingParts.push(trimmed);
    working = working.slice(0, unclosedDetailsMatch.index).trim();
    isThinkingStreaming = true;
  }

  // 4. Clean any orphaned HTML wrapper tags left over from interrupted streams
  if (/<\/?(?:details|summary)>/i.test(working)) {
    const orphanCloseIdx = working.search(/<\/details>/i);
    if (orphanCloseIdx !== -1 && thinkingParts.length === 0) {
      const beforeClose = working
        .slice(0, orphanCloseIdx)
        .replace(/<\/?(?:details|summary)>/gi, '')
        .trim();
      const afterClose = working.slice(orphanCloseIdx + '</details>'.length).trim();
      if (beforeClose && afterClose) {
        thinkingParts.push(beforeClose);
        working = afterClose;
      } else {
        working = working.replace(/<\/?(?:details|summary)>/gi, '');
      }
    } else {
      working = working.replace(/<\/?(?:details|summary)>/gi, '');
    }
  }

  // 5. [Thinking]\n...\n\nAnswer format
  const bracketFollowMatch = working.match(/^\s*\[Thinking\]\s*\n([\s\S]*?)\n\s*\n+([\s\S]*)$/i);
  if (bracketFollowMatch) {
    const trimmed = bracketFollowMatch[1].trim();
    if (trimmed) thinkingParts.push(trimmed);
    working = bracketFollowMatch[2];
  } else {
    const bracketOnlyMatch = working.match(/^\s*\[Thinking\]\s*\n?([\s\S]*)$/i);
    if (bracketOnlyMatch) {
      const trimmed = bracketOnlyMatch[1].trim();
      if (trimmed) thinkingParts.push(trimmed);
      working = '';
      isThinkingStreaming = true;
    }
  }

  // 6. Streaming "> *Reasoning:* ..." prefix before answer tokens arrive
  const blockquoteReasoning = working.match(/^\s*>\s*\*Reasoning:\*\s*([\s\S]*)$/i);
  if (blockquoteReasoning) {
    const trimmed = blockquoteReasoning[1].trim();
    if (trimmed) thinkingParts.push(trimmed);
    working = '';
    isThinkingStreaming = true;
  }

  const combinedThinking = thinkingParts
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n\n---\n\n');

  const answer = working.trim();

  // If answer has already begun, thinking phase is complete
  if (answer.length > 0) {
    isThinkingStreaming = false;
  }

  return {
    thinking: combinedThinking || null,
    answer,
    isThinkingStreaming,
  };
}
