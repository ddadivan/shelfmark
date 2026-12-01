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

/**
 * A reader for an event stream (ADR 0052, plan 10.1; Ask your shelf and Ask about this article):
 * `narrow` turns one parsed payload into an event or `null` (skipped). Events are `data: <json>` lines ended by a
 * blank line. Text may arrive split anywhere, several events in one chunk or one event over many;
 * lines without `data:` (comments, other fields), broken JSON and unknown event types are skipped.
 */
export function createSseParser<T>(narrow: (value: unknown) => T | null): SseParser<T> {
  let buffer = '';
  const drain = (final: boolean): T[] => {
    const blocks = buffer.split('\n\n');
    buffer = final ? '' : (blocks.pop() ?? '');
    return blocks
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
