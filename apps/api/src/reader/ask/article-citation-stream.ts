import {
  ARTICLE_ASK_LIMIT,
  ASK_EVENT_TYPE,
  type ArticleAskCiteEvent,
  type AskTextEvent,
} from '@shelfmark/contracts';

/** A complete article marker: `[¶N]`, one to five digits. */
const MARKER = /^\[¶(\d{1,5})\]/u;
/** What may still become a marker once more text arrives. */
const PARTIAL = /^\[¶?\d{0,5}$/u;

/**
 * Turns the model's text deltas into `text` and `cite` events (ADR 0063 section 5). A `[¶N]` with
 * `1 <= N <= blockCount` becomes `{ type: 'cite', block: N }`; a marker with any other number is
 * dropped (never shown, never cited), so no citation can point outside the copy. A marker split
 * across deltas is held back (a few characters at most). Other brackets pass as text. Text stops at
 * `ARTICLE_ASK_LIMIT.AnswerMax` UTF-16 units, markers included (the same unit as the history check, so
 * a finished answer always fits when sent back), which marks the answer truncated. `answer` is the
 * emitted text with its valid markers: the turn the web keeps and sends back as history.
 */
export class ArticleCitationStream {
  private buffer = '';
  private chars = 0;
  private readonly blocks: number[] = [];
  private cut = false;
  private text = '';

  constructor(
    private readonly blockCount: number,
    private readonly maxChars: number = ARTICLE_ASK_LIMIT.AnswerMax,
  ) {}

  /** The answer as emitted, with its valid `[¶N]` markers. */
  get answer(): string {
    return this.text;
  }

  /** Block numbers cited, in the order cited (repeats kept). */
  get cited(): readonly number[] {
    return this.blocks;
  }

  get truncated(): boolean {
    return this.cut;
  }

  /** Whether any text has been emitted. */
  get hasText(): boolean {
    return this.chars > 0;
  }

  push(delta: string): (AskTextEvent | ArticleAskCiteEvent)[] {
    if (this.cut) return [];
    this.buffer += delta;
    return this.drain(false);
  }

  /** Emits what is held back (a partial marker is text after all). */
  flush(): (AskTextEvent | ArticleAskCiteEvent)[] {
    if (this.cut) return [];
    return this.drain(true);
  }

  private drain(final: boolean): (AskTextEvent | ArticleAskCiteEvent)[] {
    const events: (AskTextEvent | ArticleAskCiteEvent)[] = [];
    let text = '';
    while (this.buffer.length > 0) {
      const open = this.buffer.indexOf('[');
      if (open === -1) {
        text += this.buffer;
        this.buffer = '';
        break;
      }
      text += this.buffer.slice(0, open);
      this.buffer = this.buffer.slice(open);
      const marker = MARKER.exec(this.buffer);
      if (marker !== null) {
        const block = Number(marker[1]);
        this.buffer = this.buffer.slice(marker[0].length);
        if (block >= 1 && block <= this.blockCount) {
          this.emitText(text, events);
          text = '';
          if (this.cut) return events;
          if (this.text.length + marker[0].length > this.maxChars) {
            this.cut = true;
            this.buffer = '';
            return events;
          }
          this.blocks.push(block);
          this.text += marker[0];
          events.push({ type: ASK_EVENT_TYPE.Cite, block });
        }
        continue;
      }
      if (!final && PARTIAL.test(this.buffer)) break;
      text += '[';
      this.buffer = this.buffer.slice(1);
    }
    this.emitText(text, events);
    return events;
  }

  private emitText(text: string, events: (AskTextEvent | ArticleAskCiteEvent)[]): void {
    if (text === '' || this.cut) return;
    const room = this.maxChars - this.text.length;
    if (text.length > room) {
      this.cut = true;
      this.buffer = '';
      let kept = room > 0 ? text.slice(0, room) : '';
      // Never end on half of a surrogate pair.
      if (/[\uD800-\uDBFF]$/u.test(kept)) kept = kept.slice(0, -1);
      if (kept !== '') {
        this.chars += kept.length;
        this.text += kept;
        events.push({ type: ASK_EVENT_TYPE.Text, text: kept });
      }
      return;
    }
    this.chars += text.length;
    this.text += text;
    events.push({ type: ASK_EVENT_TYPE.Text, text });
  }
}
