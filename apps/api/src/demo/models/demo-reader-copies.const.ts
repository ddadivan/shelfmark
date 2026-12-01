import type { DemoReaderCopy } from './demo-reader-copy.interface';

/**
 * Two seed articles with a stored Reader copy and a few highlights (ADR 0063), so the demo shows
 * marks, a note, the Notebook and the Highlights page. The text is short, original summary prose.
 */
export const DEMO_READER_COPIES: readonly DemoReaderCopy[] = [
  {
    url: 'https://12factor.net/',
    title: 'The Twelve-Factor App',
    paragraphs: [
      'The twelve-factor app is a methodology for building software-as-a-service apps that are easy to deploy and easy to scale.',
      'One codebase tracked in revision control, many deploys. Explicitly declare and isolate dependencies, and never rely on the implicit existence of system-wide packages.',
      'Store config in the environment. An app’s config is everything that is likely to vary between deploys, such as credentials and resource handles.',
      'Execute the app as one or more stateless processes. Any data that needs to persist must be stored in a stateful backing service, typically a database.',
      'Maximize robustness with fast startup and graceful shutdown: processes are disposable and can be started or stopped at a moment’s notice.',
    ],
    highlights: [
      {
        quote: 'Store config in the environment.',
        note: 'Check the new service for hard-coded URLs.',
      },
      { quote: 'processes are disposable' },
      { quote: 'easy to deploy and easy to scale' },
    ],
  },
  {
    url: 'https://paulgraham.com/greatwork.html',
    title: 'How to Do Great Work',
    paragraphs: [
      'The way to do great work is to find something you are deeply curious about and keep going long after it stops being easy.',
      'Choose a field where you have a taste for what is good. Taste is what tells you which problems are worth the years you will spend on them.',
      'Do not wait for permission. Start with small projects, finish them, and let each one point to the next.',
      'Curiosity compounds: the more you learn, the more questions you can ask, and good questions are where original work begins.',
    ],
    highlights: [
      {
        quote: 'Taste is what tells you which problems are worth the years you will spend on them.',
        note: 'Re-read before picking the next side project.',
      },
      { quote: 'Curiosity compounds' },
    ],
  },
];
