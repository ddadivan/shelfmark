import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonComponent } from '@shelfmark/ui';
import { toSignal } from '@angular/core/rxjs-interop';
import { pluralKey } from '../../../../../core/i18n/plural-key';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { NotebookService } from '../../services/notebook.service';

/**
 * "Notebook" with the count of highlights in the head of the Reader (`Main` board); pressed it
 * opens or closes the Notebook. The count is hidden at 0 and the button keeps a name that says it.
 */
@Component({
  selector: 'app-notebook-button',
  imports: [TranslocoPipe, ButtonComponent],
  templateUrl: './notebook-button.component.html',
  styleUrl: './notebook-button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookButtonComponent {
  protected readonly notebook = inject(NotebookService);
  protected readonly store = inject(HighlightsStore);
  private readonly transloco = inject(TranslocoService);
  private readonly i18n = toSignal(this.transloco.events$, { initialValue: undefined });

  /** "Notebook, 3 highlights": the whole name (the visible count alone says little). */
  protected readonly name = computed(() => {
    this.i18n();
    const count = this.store.count();
    return count === 0
      ? this.transloco.translate('notebook.button.empty')
      : this.transloco.translate(pluralKey('notebook.button.count', count), { count });
  });
}
