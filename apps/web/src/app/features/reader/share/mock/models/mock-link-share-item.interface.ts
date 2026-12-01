/** One picked passage as the mock share keeps it (so a guest in another browser context sees it). */
export interface MockLinkShareItem {
  id: string;
  text: string;
  note: string | null;
}
