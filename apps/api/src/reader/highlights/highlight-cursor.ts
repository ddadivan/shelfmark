import { BadRequestException } from '@nestjs/common';
import { LINK_ERROR_MESSAGE, PAGE_LIMIT } from '@shelfmark/contracts';
import { isRecord } from '../../common/util/is-record';
import { HIGHLIGHT_CURSOR_VERSION } from './models/highlight-cursor-version.const';
import type { HighlightCursor } from './models/highlight-cursor.interface';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Opaque cursor text: base64url of the JSON `{v, s, k, id}`. */
export function encodeHighlightCursor(cursor: Omit<HighlightCursor, 'v'>): string {
  return Buffer.from(JSON.stringify({ v: HIGHLIGHT_CURSOR_VERSION, ...cursor }), 'utf8').toString(
    'base64url',
  );
}

function invalid(): BadRequestException {
  return new BadRequestException(LINK_ERROR_MESSAGE.InvalidCursor);
}

/**
 * Decodes and checks a cursor. Malformed text, another version or a cursor issued for another sort
 * is a 400: a cursor only continues the list it came from.
 */
export function decodeHighlightCursor(raw: string, sort: string): HighlightCursor {
  if (raw.length > PAGE_LIMIT.CursorMax) throw invalid();
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  if (!isRecord(parsed)) throw invalid();
  const { v, s, k, id } = parsed;
  if (v !== HIGHLIGHT_CURSOR_VERSION || s !== sort) throw invalid();
  if (typeof k !== 'string' || typeof id !== 'string' || !UUID.test(id)) throw invalid();
  return { v, s, k, id };
}

/** `true` when `text` is the ISO form of a real instant (the `createdAt` keys). */
export function isIsoTime(text: string): boolean {
  const time = new Date(text);
  return !Number.isNaN(time.getTime()) && time.toISOString() === text;
}
