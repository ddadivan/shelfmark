import { ARTICLE_PROMPT_BLOCK } from '../models/article-prompt-block.const';
import type { DigestDraftInput } from '../models/digest-draft-input.interface';
import { DIGEST_KIND_TASK } from './digest-kind-task.const';

/** The reader's goal as plain data: control characters as spaces, `<` escaped. */
function clean(text: string): string {
  return text
    .replace(/\p{Cc}/gu, ' ')
    .replaceAll('<', '&lt;')
    .trim();
}

function block(tag: string, body: string): string {
  return `<${tag}>\n${body}\n</${tag}>`;
}

/**
 * The user message of a Digest draft: the task of the kind, the goal (only for the `goal` kind) and
 * the saved copy as numbered blocks, each in its own delimited block.
 */
export function buildDigestPrompt(input: DigestDraftInput): string {
  const parts = [block(ARTICLE_PROMPT_BLOCK.Task, DIGEST_KIND_TASK[input.kind])];
  const goal = clean(input.goal);
  if (goal !== '') parts.push(block(ARTICLE_PROMPT_BLOCK.Goal, goal));
  parts.push(block(ARTICLE_PROMPT_BLOCK.Article, input.article));
  return parts.join('\n\n');
}
