import type { NOTEBOOK_TAB } from './notebook-tab.const';

/** One of `NOTEBOOK_TAB`. */
export type NotebookTab = (typeof NOTEBOOK_TAB)[keyof typeof NOTEBOOK_TAB];
