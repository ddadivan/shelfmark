/** Whether text and a closing `done` or `error` went out through the sink. */
export interface ArticleAskProgress {
  text: boolean;
  ended: boolean;
}
