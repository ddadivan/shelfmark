import type { STREAMING_CITE_STYLE } from './streaming-cite-style.const';

export type StreamingCiteStyle = (typeof STREAMING_CITE_STYLE)[keyof typeof STREAMING_CITE_STYLE];
