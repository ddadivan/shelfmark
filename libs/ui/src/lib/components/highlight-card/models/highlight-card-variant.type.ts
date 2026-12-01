import type { HIGHLIGHT_CARD_VARIANT } from './highlight-card-variant.const';

/** One of `HIGHLIGHT_CARD_VARIANT`. */
export type HighlightCardVariant =
  (typeof HIGHLIGHT_CARD_VARIANT)[keyof typeof HIGHLIGHT_CARD_VARIANT];
