import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TabPanel } from '@angular/aria/tabs';

/**
 * The panel of one tab of `ui-tabs`: `role="tabpanel"`, labelled by its tab, `hidden` while the
 * tab is not selected. `value` is the tab's `value`. Put it directly inside `<ui-tabs>`.
 */
@Component({
  selector: 'ui-tab-panel',
  hostDirectives: [{ directive: TabPanel, inputs: ['value'] }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ui-tab-panel' },
  template: '<ng-content />',
  styleUrl: './tab-panel.component.scss',
})
export class TabPanelComponent {}
