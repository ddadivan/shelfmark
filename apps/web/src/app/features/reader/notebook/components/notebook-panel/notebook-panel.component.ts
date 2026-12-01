import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { toSignal } from '@angular/core/rxjs-interop';
import { ButtonComponent, TabPanelComponent, TabsComponent, type TabItem } from '@shelfmark/ui';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { NOTEBOOK_TAB } from '../../models/notebook-tab.const';
import type { NotebookSource } from '../../models/notebook-source.interface';
import { NotebookService } from '../../services/notebook.service';
import { NotebookHighlightsComponent } from '../notebook-highlights/notebook-highlights.component';
import { NotebookAskComponent } from '../notebook-ask/notebook-ask.component';
import { NotebookDigestComponent } from '../notebook-digest/notebook-digest.component';

/**
 * The Notebook (Reader next, `Highlights` board): the 400px panel beside the article on a desktop
 * and a tablet, the body of a sheet on a phone (`embedded`: the sheet has the title and the close
 * button). Tabs Highlights, Digest and Ask (Ask only while Ask is on).
 */
@Component({
  selector: 'app-notebook-panel',
  imports: [
    TranslocoPipe,
    ButtonComponent,
    TabPanelComponent,
    TabsComponent,
    NotebookAskComponent,
    NotebookDigestComponent,
    NotebookHighlightsComponent,
  ],
  templateUrl: './notebook-panel.component.html',
  styleUrl: './notebook-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.notebook-panel--embedded]': 'embedded()' },
})
export class NotebookPanelComponent {
  readonly source = input.required<NotebookSource>();
  /** Inside a sheet: no head of its own. */
  readonly embedded = input(false, { transform: booleanAttribute });

  protected readonly notebook = inject(NotebookService);
  protected readonly store = inject(HighlightsStore);
  protected readonly ai = inject(AiSettingsStore);
  protected readonly NOTEBOOK_TAB = NOTEBOOK_TAB;
  private readonly transloco = inject(TranslocoService);
  private readonly i18n = toSignal(this.transloco.events$, { initialValue: undefined });

  protected readonly tabs = computed<TabItem[]>(() => {
    this.i18n();
    const tabs: TabItem[] = [
      {
        value: NOTEBOOK_TAB.Highlights,
        label: this.transloco.translate('notebook.tabs.highlights'),
        count: this.store.count(),
      },
      { value: NOTEBOOK_TAB.Digest, label: this.transloco.translate('notebook.tabs.digest') },
    ];
    if (this.ai.askOn()) {
      tabs.push({ value: NOTEBOOK_TAB.Ask, label: this.transloco.translate('notebook.tabs.ask') });
    }
    return tabs;
  });
}
