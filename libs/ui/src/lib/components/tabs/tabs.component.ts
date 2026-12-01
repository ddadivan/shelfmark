import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Tab, TabList, Tabs } from '@angular/aria/tabs';
import type { TabItem } from './models/tab-item.interface';

/**
 * Tabs over panels (the Notebook panel: Highlights · Digest · Ask), on the Angular Aria tabs
 * pattern: `role="tablist"` named by `ariaLabel`, one tab stop, Left / Right (Up / Down is not
 * used) move and select, Home / End jump, each panel is a `role="tabpanel"` labelled by its tab.
 * The look is the segmented control's: a `surface-hover` track, the selected tab lifted on
 * `surface`. A count after the label ("Highlights 3") shows when above 0.
 *
 * ```html
 * <ui-tabs [items]="items" [(value)]="tab" ariaLabel="Notebook">
 *   <ui-tab-panel value="highlights">...</ui-tab-panel>
 *   <ui-tab-panel value="digest">...</ui-tab-panel>
 * </ui-tabs>
 * ```
 *
 * Only the panel of the selected tab is shown (the others are `hidden`); a feature that does not
 * want the others kept alive wraps their content in `@if (tab() === 'x')`. Every string comes in
 * through the inputs.
 */
@Component({
  selector: 'ui-tabs',
  imports: [Tab, TabList],
  hostDirectives: [Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ui-tabs' },
  templateUrl: './tabs.component.html',
  styleUrl: './tabs.component.scss',
})
export class TabsComponent {
  /** The tabs, in order. */
  readonly items = input.required<readonly TabItem[]>();
  /** The `value` of the selected tab. */
  readonly value = model<string | undefined>(undefined);
  /** Accessible name of the tab list ("Notebook"). */
  readonly ariaLabel = input<string>();

  protected select(value: string | undefined): void {
    this.value.set(value);
  }
}
