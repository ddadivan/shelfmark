import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonComponent } from '@shelfmark/ui';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { NOTEBOOK_TAB } from '../../models/notebook-tab.const';
import { NotebookService } from '../../services/notebook.service';

/**
 * "Ask about this article" in the head of the Reader (the spark beside the Notebook button, `Ask`
 * board): opens the Notebook on its Ask tab with focus in the question field; pressed again it
 * closes the Notebook. Only while Ask is on.
 */
@Component({
  selector: 'app-ask-article-button',
  imports: [TranslocoPipe, ButtonComponent],
  template: `
    @if (ai.askOn()) {
      <ui-button
        variant="ghost"
        size="sm"
        iconOnly
        iconLeft="spark"
        [ariaPressed]="active()"
        [ariaLabel]="'articleAsk.open' | transloco"
        (click)="toggle()"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AskArticleButtonComponent {
  protected readonly ai = inject(AiSettingsStore);
  private readonly notebook = inject(NotebookService);
  /** The Notebook shows its Ask tab. */
  protected readonly active = computed(
    () => this.notebook.open() && this.notebook.tab() === NOTEBOOK_TAB.Ask,
  );

  protected toggle(): void {
    if (this.active()) {
      this.notebook.close(true);
    } else {
      this.notebook.show(NOTEBOOK_TAB.Ask, 'composer');
    }
  }
}
