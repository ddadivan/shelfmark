import type { INPUT_VARIANT } from './input-variant.const';

/** `field`: the bordered form field; `search`: the Shelf search field of the header. */
export type InputVariant = (typeof INPUT_VARIANT)[keyof typeof INPUT_VARIANT];
