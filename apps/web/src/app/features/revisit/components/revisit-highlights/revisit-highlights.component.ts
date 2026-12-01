import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { HighlightListItem } from '@shelfmark/contracts';
import { ButtonComponent, HIGHLIGHT_CARD_VARIANT, HighlightCardComponent } from '@shelfmark/ui';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { Translate } from '../../../../core/i18n/translate.service';
import { APP_PATH } from '../../../../models/app-path.const';
import { highlightOpenParams } from '../../../highlights/utils/highlight-open-params';
import { RevisitHighlights } from '../../services/revisit-highlights.service';

/**
 * "From your highlights" (Reader next, `Revisit` board): three highlights marked a month ago or
 * earlier as cards (the passage on the sage, the note, "article · date") with "Open at this
 * place", and "Show others" for three more. Inside the Revisit page (its `RevisitHighlights`).
 */
@Component({
  selector: 'app-revisit-highlights',
  imports: [TranslocoPipe, ButtonComponent, HighlightCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './revisit-highlights.component.html',
  styleUrl: './revisit-highlights.component.scss',
})
export class RevisitHighlightsComponent {
  protected readonly highlights = inject(RevisitHighlights);
  private readonly router = inject(Router);
  private readonly locale = inject(LocaleService);
  private readonly translate = inject(Translate);
  private readonly now = Date.now();
  protected readonly CARD = HIGHLIGHT_CARD_VARIANT;
  protected readonly count = computed(() => this.highlights.items().length);

  protected meta(item: HighlightListItem): string {
    this.locale.lang();
    return `${item.link.title} · ${this.locale.formatSaved(item.createdAt, this.now)}`;
  }

  protected openLabel(item: HighlightListItem): string {
    this.locale.lang();
    return this.translate.t('revisit.highlights.openLabel', { title: item.link.title });
  }

  protected async open(item: HighlightListItem): Promise<void> {
    await this.router.navigate(['/', APP_PATH.Links], {
      queryParams: highlightOpenParams(item.link.id, item.id),
    });
  }
}
