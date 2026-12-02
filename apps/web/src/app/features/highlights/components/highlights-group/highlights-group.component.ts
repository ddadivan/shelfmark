import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Highlight, HighlightArticleGroup } from '@shelfmark/contracts';
import {
  ButtonComponent,
  FaviconComponent,
  HighlightCardComponent,
  FluidHoverDirective,
} from '@shelfmark/ui';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { Translate } from '../../../../core/i18n/translate.service';
import { APP_PATH } from '../../../../models/app-path.const';
import { PREVIEW_QUERY_PARAM } from '../../../../models/preview-query-param.const';
import { ownImageUrl } from '../../../links/utils/link-view';

/**
 * One article of the Highlights page (`AllHighlights` board): a bordered group with the favicon,
 * the title (it opens the article), "host · N highlights", the first two highlights (all of them
 * once "+N more" was used, `highlights`) and, under them, "+N more". A passage opens the article
 * at that place (`opened`); `expandRequested` asks the page for the rest.
 */
@Component({
  selector: 'app-highlights-group',
  imports: [
    FluidHoverDirective,
    TranslocoPipe,
    RouterLink,
    ButtonComponent,
    FaviconComponent,
    HighlightCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './highlights-group.component.html',
  styleUrl: './highlights-group.component.scss',
})
export class HighlightsGroupComponent {
  readonly group = input.required<HighlightArticleGroup>();
  /** All matching highlights of the article, once the person opened "+N more". */
  readonly highlights = input<readonly Highlight[] | undefined>(undefined);

  /** A passage was used: the highlight id. */
  readonly opened = output<string>();
  readonly expandRequested = output<void>();

  private readonly translate = inject(Translate);
  private readonly locale = inject(LocaleService);
  private readonly now = Date.now();
  protected readonly linksPath = ['/', APP_PATH.Links];

  protected readonly shown = computed(() => this.highlights() ?? this.group().items);
  protected readonly rest = computed(() =>
    this.highlights() ? 0 : Math.max(0, this.group().count - this.group().items.length),
  );
  protected readonly previewParams = computed(() => ({
    [PREVIEW_QUERY_PARAM]: this.group().link.id,
  }));
  protected readonly favicon = computed(() => ownImageUrl(this.group().link.faviconUrl));
  protected readonly letter = computed(
    () => this.group().link.host.charAt(0).toLocaleUpperCase() || '?',
  );
  protected readonly summary = computed(() => {
    this.locale.lang();
    return `${this.group().link.host} · ${this.translate.plural('highlights.page.count', this.group().count)}`;
  });

  protected when(item: Highlight): string {
    this.locale.lang();
    return this.locale.formatSaved(item.createdAt, this.now);
  }

  protected quote(item: Highlight): string {
    this.locale.lang();
    return this.translate.t('highlights.page.openAtPlace', { text: item.text });
  }
}
