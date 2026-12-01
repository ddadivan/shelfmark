import type { AskEvent } from '@shelfmark/contracts';
import type { SseParser } from '../models/sse-parser.interface';
import { toAskEvent } from './to-ask-event';

const DATA = 'data:';

function parseBlock<T>(block: string, narrow: (value: unknown) => T | null): T | null {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith(DATA))
    .map((line) => line.slice(DATA.length).replace(/^ /u, ''))
    .join('\n');
  if (data === '') {
    return null;
  }
  try {
    return narrow(JSON.parse(data));
  } catch {
    return null;
  }
}

/** The longest event the reader keeps (characters): a block beyond it is dropped, never buffered whole. */
export const SSE_BLOCK_MAX = 64 * 1024;

/**
 * A reader for an event stream (ADR 0052, plan 10.1; Ask your shelf and Ask about this article):
 * `narrow` turns one parsed payload into an event or `null` (skipped). Events are `data: <json>`
 * lines ended by a blank line. Text may arrive split anywhere, several events in one chunk or one
 * event over many; lines without `data:` (comments, other fields), broken JSON and unknown event
 * types are skipped. An event longer than `SSE_BLOCK_MAX` characters is dropped (the reader skips
 * to the next blank line), so a stream that never ends an event cannot grow the buffer.
 */
export function createSseParser<T>(narrow: (value: unknown) => T | null): SseParser<T> {
  let buffer = '';
  // Inside an event that passed the limit: everything up to the next blank line is skipped.
  let skipping = false;
  const drain = (final: boolean): T[] => {
    if (skipping) {
      const end = buffer.indexOf('\n\n');
      if (end === -1) {
        buffer = '';
        return [];
      }
      buffer = buffer.slice(end + 2);
      skipping = false;
    }
    const blocks = buffer.split('\n\n');
    buffer = final ? '' : (blocks.pop() ?? '');
    if (buffer.length > SSE_BLOCK_MAX) {
      buffer = '';
      skipping = true;
    }
    return blocks
      .filter((block) => block.length <= SSE_BLOCK_MAX)
      .map((block) => parseBlock(block, narrow))
      .filter((event): event is T => event !== null);
  };
  return {
    push(chunk: string): T[] {
      buffer += chunk.replace(/\r\n?/gu, '\n');
      return drain(false);
    },
    end(): T[] {
      return drain(true);
    },
  };
}

/** The reader of the `POST /api/ai/ask` stream. */
export function createAskSseParser(): SseParser<AskEvent> {
  return createSseParser(toAskEvent);
}
