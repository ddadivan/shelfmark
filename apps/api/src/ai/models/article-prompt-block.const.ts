/**
 * Block names of the article prompts (Ask about this article and the Digest draft); the system
 * prompts refer to them. Free text inside them has `<` escaped.
 */
export const ARTICLE_PROMPT_BLOCK = {
  Article: 'article',
  Quote: 'quote',
  History: 'history',
  Question: 'question',
  Goal: 'goal',
  Task: 'task',
} as const;
