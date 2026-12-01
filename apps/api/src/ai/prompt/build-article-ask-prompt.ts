import { ARTICLE_PROMPT_BLOCK } from '../models/article-prompt-block.const';
import type { ArticleAskInput } from '../models/article-ask-input.interface';

/** Untrusted text as plain data: control characters as spaces (newlines kept), `<` escaped. */
function clean(text: string): string {
  return text
    .replace(/\p{Cc}/gu, (char) => (char === '\n' ? char : ' '))
    .replaceAll('<', '&lt;')
    .trim();
}

function block(tag: string, body: string, attributes = ''): string {
  return `<${tag}${attributes}>\n${body}\n</${tag}>`;
}

/**
 * The two parts of the user message (the first is the cache breakpoint): the saved copy in its own
 * delimited block, then the earlier turns (JSON, `<` escaped, the client's data), the selected quote
 * and the question. Everything the page, the browser or the person typed is fenced and escaped.
 */
export function buildArticleAskPrompt(input: ArticleAskInput): { article: string; turn: string } {
  const parts: string[] = [];
  if (input.history.length > 0) {
    const turns = input.history.map((turn) => ({
      question: clean(turn.question),
      answer: clean(turn.answer),
    }));
    parts.push(
      block(ARTICLE_PROMPT_BLOCK.History, JSON.stringify(turns).replaceAll('<', '\\u003c')),
    );
  }
  if (input.quote !== null) {
    parts.push(
      block(
        ARTICLE_PROMPT_BLOCK.Quote,
        clean(input.quote.text),
        ` block="${Math.trunc(input.quote.blockNumber)}"`,
      ),
    );
  }
  parts.push(block(ARTICLE_PROMPT_BLOCK.Question, clean(input.question)));
  return {
    article: block(ARTICLE_PROMPT_BLOCK.Article, input.article),
    turn: parts.join('\n\n'),
  };
}
