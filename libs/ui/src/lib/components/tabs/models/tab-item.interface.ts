/** One tab of `ui-tabs`; `label` is already translated. */
export interface TabItem {
  /** Matches the `value` of its `ui-tab-panel`. */
  readonly value: string;
  readonly label: string;
  /** A count shown after the label ("Highlights 3"); left out when `undefined` or 0. */
  readonly count?: number;
  /** Extra text for screen readers instead of the visible label plus count. */
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
}
