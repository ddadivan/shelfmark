/** A piece of a mock answer: plain `text`, or a citation of paragraph `cite` (`¶N`). */
export type MockArticlePart = { readonly text: string } | { readonly cite: number };
