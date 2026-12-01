import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TabPanel } from '@angular/aria/tabs';

/**
 * The panel of one tab of `ui-tabs`: `role="tabpanel"`, labelled by its tab, `hidden` and `inert`
 * while the tab is not selected (never drawn, out of the accessibility tree, at every width).
 * `value` is the tab's `value`. Put it directly inside `<ui-tabs>`.
 */
@Component({
  selector: 'ui-tab-panel',
  hostDirectives: [{ directive: TabPanel, inputs: ['value'] }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ui-tab-panel', '[attr.hidden]': 'panel.visible() ? null : ""' },
  template: '<ng-content />',
  styleUrl: './tab-panel.component.scss',
})
export class TabPanelComponent {
  /** Angular Aria only sets `inert` on a closed panel (it stays drawn), so `hidden` is added here. */
  protected readonly panel = inject(TabPanel, { self: true });
}
