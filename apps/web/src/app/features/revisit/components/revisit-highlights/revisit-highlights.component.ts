import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { HighlightListItem } from '@shelfmark/contracts';
import {
  ButtonComponent,
  HIGHLIGHT_CARD_VARIANT,
  HighlightCardComponent,
  SKELETON_SHAPE,
  SkeletonComponent,
} from '@shelfmark/ui';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { Translate } from '../../../../core/i18n/translate.service';
import { APP_PATH } from '../../../../models/app-path.const';
import { highlightOpenParams } from '../../../highlights/utils/highlight-open-params';
import { truncateText } from '../../../highlights/utils/truncate-text';
import { HIGHLIGHT_LIMIT } from '@shelfmark/contracts';
import { REVISIT_HIGHLIGHT_LIMIT } from '../../models/revisit-highlight-limit.const';
import { RevisitHighlights } from '../../services/revisit-highlights.service';

/**
 * "From your highlights" (Reader next, `Revisit` board): three highlights marked a month ago or
 * earlier as cards (the passage on the sage, the note, "article · date") with "Open at this
 * place", and "Show others" for three more. Inside the Revisit page (its `RevisitHighlights`).
 */
@Component({
  selector: 'app-revisit-highlights',
  imports: [TranslocoPipe, ButtonComponent, HighlightCardComponent, SkeletonComponent],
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
  protected readonly SKELETON_SHAPE = SKELETON_SHAPE;
  /** The placeholders while the group is out: as many cards as the API draws. */
  protected readonly placeholders = Array.from(
    { length: HIGHLIGHT_LIMIT.RevisitCount },
    (_, n) => n,
  );

  protected passage(item: HighlightListItem): string {
    return truncateText(item.text, REVISIT_HIGHLIGHT_LIMIT.PassageMax);
  }

  protected note(item: HighlightListItem): string | null {
    return item.note === null ? null : truncateText(item.note, REVISIT_HIGHLIGHT_LIMIT.NoteMax);
  }

  protected meta(item: HighlightListItem): string {
    this.locale.lang();
    const title = truncateText(item.link.title, REVISIT_HIGHLIGHT_LIMIT.TitleMax);
    return `${title} · ${this.locale.formatSaved(item.createdAt, this.now)}`;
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
