import { DIGEST_KIND } from '@shelfmark/contracts';

/** What each Digest kind asks the model to write. */
export const DIGEST_KIND_TASK = {
  [DIGEST_KIND.KeyPoints]: 'the most important points of the article, one per item',
  [DIGEST_KIND.Summary]: 'a short summary of the article as a few short items in reading order',
  [DIGEST_KIND.ActionSteps]:
    'the concrete steps the article tells the reader to take, one step per item, in order',
  [DIGEST_KIND.Terms]: 'the key terms of the article, each as "Term: one-line meaning"',
  [DIGEST_KIND.Questions]: 'questions the article answers, one per item',
  [DIGEST_KIND.Goal]: 'what in the article matters for the reader goal given in <goal>',
} as const;
