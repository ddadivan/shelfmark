import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { REDISCOVER_MODE, type LinkResponse } from '@shelfmark/contracts';
import {
  ButtonComponent,
  EmptyStateComponent,
  FluidHoverDirective,
  HistoryRowComponent,
  IconComponent,
  ICON_SIZE,
  TooltipDirective,
} from '@shelfmark/ui';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { UserSettingsStore } from '../../../../stores/user-settings.store';
import { LinkActionsService } from '../../../links/services/link-actions.service';
import { linkHost, ownImageUrl, safeHref } from '../../../links/utils/link-view';
import { READ_LATER } from '../../models/read-later.const';
import { RediscoverStore } from '../../services/rediscover.store';

/**
 * The Forgotten view of Recently opened (F8, #512; the phone sheet shows the same one): 3 to 5
 * older links not opened for a long time, as flat history rows (as on the Opened tab) with Remind me
 * and Not interested, and a × that hides
 * the block until next week. In `theme` mode the lead names the recent theme with the spark (AI);
 * in `forgotten` mode there is no mark. Read later renders only when #396 provides it. Without
 * items (or once the block is gone) a small empty state.
 */
@Component({
  selector: 'app-forgotten-list',
  imports: [
    TranslocoPipe,
    ButtonComponent,
    EmptyStateComponent,
    FluidHoverDirective,
    HistoryRowComponent,
    IconComponent,
    TooltipDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './forgotten-list.component.html',
  styleUrl: './forgotten-list.component.scss',
})
export class ForgottenListComponent {
  protected readonly store = inject(RediscoverStore);
  private readonly locale = inject(LocaleService);
  private readonly actions = inject(LinkActionsService);
  private readonly transloco = inject(TranslocoService);
  protected readonly newTab = inject(UserSettingsStore).openInNewTab;
  /** Read later (#396), only once that feature provides it. */
  protected readonly readLater = inject(READ_LATER, { optional: true });
  protected readonly ICON_SIZE = ICON_SIZE;
  protected readonly safeHref = safeHref;
  protected readonly linkHost = linkHost;
  protected readonly ownImageUrl = ownImageUrl;

  /** The recent theme in `theme` mode, else `null` (no AI mark). */
  protected readonly theme = computed(() => {
    const block = this.store.block();
    return block?.mode === REDISCOVER_MODE.Theme ? block.theme : null;
  });

  constructor() {
    void this.store.load();
  }

  protected savedMonth(link: LinkResponse): string {
    return this.locale
      .dateTimeFormat({ month: 'long', year: 'numeric' })
      .format(new Date(link.createdAt));
  }

  /** The short month of the save at the row's end ("Mar 2025"). */
  protected savedShort(link: LinkResponse): string {
    return this.locale
      .dateTimeFormat({ month: 'short', year: 'numeric' })
      .format(new Date(link.createdAt));
  }

  /** Hidden text after the title: the full "Saved in …" line, and the new-tab note. */
  protected description(link: LinkResponse): string {
    const saved = this.transloco.translate('rediscover.saved', { month: this.savedMonth(link) });
    return this.newTab()
      ? `${saved}. ${this.transloco.translate('links.item.opensInNewTab')}`
      : saved;
  }

  protected opened(link: LinkResponse): void {
    this.actions.open(link);
  }

  protected remind(link: LinkResponse): void {
    void this.actions.remind(link);
  }
}
