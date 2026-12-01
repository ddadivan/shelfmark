/** The deadlines of one article answer, in milliseconds (injectable so specs need no long waits). */
export interface ArticleAskDeadlines {
  /** Hard stop of the whole stream, inside the platform `maxDuration`. */
  streamMaxMs: number;
  /** The model must produce its first text within this time. */
  firstOutputMs: number;
}
