import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { EmptyStateComponent, type IconName } from '@shelfmark/ui';
import { NOTEBOOK_TAB } from '../../models/notebook-tab.const';

/**
 * An empty tab of the Notebook: Digest and Ask are built on their own branches (reader-ai-web);
 * until then the tab says what it will hold. `kind` is the translation group (`digest`, `ask`).
 */
@Component({
  selector: 'app-notebook-placeholder',
  imports: [TranslocoPipe, EmptyStateComponent],
  template: `
    <ui-empty-state
      [heading]="'notebook.' + kind() + '.heading' | transloco"
      [text]="'notebook.' + kind() + '.text' | transloco"
      [icon]="icon()"
      [headingLevel]="3"
    />
  `,
  styles: ':host { display: block; padding: var(--space-6) var(--space-4); }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookPlaceholderComponent {
  readonly kind = input.required<typeof NOTEBOOK_TAB.Digest | typeof NOTEBOOK_TAB.Ask>();
  readonly icon = input<IconName>('lines');
}
