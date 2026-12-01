import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AI_JOB_STATUS, normalizeRuleDomain, type LinkResponse } from '@shelfmark/contracts';
import {
  BADGE_TONE,
  BadgeComponent,
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  FaviconComponent,
  FolderChipComponent,
  LongPressDirective,
  ListItemComponent,
  MenuComponent,
  MenuItemComponent,
  MenuSeparatorComponent,
  MenuTriggerDirective,
  TooltipDirective,
} from '@shelfmark/ui';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { Translate } from '../../../../core/i18n/translate.service';
import { highlightLine } from '../../utils/highlight-line';
import { ViewportService } from '../../../../core/layout/viewport.service';
import { linkKeyIntent } from '../../utils/link-select-keys';
import { LINK_KEY_INTENT } from '../../models/link-key-intent.const';
import type { LinkSelectToggle } from '../../models/link-select-toggle.interface';
import type { FolderChipView } from '../../models/folder-chip-view.interface';
import { LinkSummaryComponent } from '../../../ai/components/link-summary/link-summary.component';
import { linkHost, ownImageUrl, safeHref, siteLetter } from '../../utils/link-view';
import { ReminderFormatService } from '../../../reminders/services/reminder-format.service';

const MAX_TAGS = 2;

/** One saved link in the list view. It only renders and emits; see `LinkActionsService`. */
import { UserSettingsStore } from '../../../../stores/user-settings.store';
import { LinkPreviewRoute } from '../../../link-preview/services/link-preview-route.service';

@Component({
  selector: 'app-link-row',
  imports: [
    TranslocoPipe,
    BadgeComponent,
    ButtonComponent,
    CheckboxComponent,
    LongPressDirective,
    ChipComponent,
    FaviconComponent,
    FolderChipComponent,
    LinkSummaryComponent,
    ListItemComponent,
    MenuComponent,
    MenuItemComponent,
    MenuSeparatorComponent,
    MenuTriggerDirective,
    TooltipDirective,
  ],
  templateUrl: './link-row.component.html',
  styleUrl: './link-row.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.link-row--dense]': 'dense()' },
})
export class LinkRowComponent {
  /** Settings › Library › Open links in: a new tab (default) or the same tab. */
  protected readonly newTab = inject(UserSettingsStore).openInNewTab;
  /** The tags are left out on a phone: the row has no room for them. */
  protected readonly viewport = inject(ViewportService);
  protected readonly phone = this.viewport.phone;
  /** The meta line shows the summary (or its skeleton right after a save) instead of the domain. */
  protected readonly summarised = computed(
    () =>
      this.showDescription() &&
      (!!this.link().summary || this.link().aiStatus === AI_JOB_STATUS.Pending),
  );
  private readonly reminders = inject(ReminderFormatService);
  private readonly locale = inject(LocaleService);
  private readonly now = Date.now();
  protected readonly BADGE_TONE = BADGE_TONE;

  readonly link = input.required<LinkResponse>();
  /** Plays the fade-in of rows that replace the skeleton. */
  readonly reveal = input(false);
  /** The link's folder as a chip, in mixed feeds only (#418); `null` for none. */
  readonly folder = input<FolderChipView | null>(null);

  /** The link is shown inside a folder: its menu offers "Pin to top" (a pinned link leads the folder). */
  readonly pinnable = input(false);
  /** The link is pinned to the sidebar. */
  readonly pinnedToSidebar = input(false);

  readonly pinToTopToggled = output<void>();
  readonly pinToSidebarToggled = output<void>();

  /** Pinned to the top of the folder that is open. */
  protected readonly pinnedToTop = computed(
    () => this.pinnable() && this.link().pinnedInFolderAt !== null,
  );

  readonly opened = output<void>();
  /**
   * The page shows the link preview (#553): the eye button, "Preview here" first in the menu, Space
   * on the link, and a click that the "Clicking a link" setting (or an open preview) turns into a
   * preview ask `previewRequested`.
   */
  readonly previewable = input(false);
  /**
   * Headlines view (Shelf LinkRow): one 40px line with the favicon, title, domain, folder and
   * date; the tags, summary and badges stay out. Phones keep the title and the date.
   */
  readonly headline = input(false);
  /** The description (the summary) in the meta line: the View menu's Description switch. */
  readonly showDescription = input(true);
  /** The first highlight and its count (one line; the marker and count in Headlines): the View menu's Highlights switch. */
  readonly showHighlights = input(true);
  private readonly translate = inject(Translate);
  protected readonly highlightLine = computed(() =>
    highlightLine(this.link().highlights, this.showHighlights(), (count, text) =>
      this.translate.plural('links.highlightLine.label', count, { text }),
    ),
  );
  /** The compact list beside the desktop preview (#553): no tags, the title gets the room. */
  readonly dense = input(false);
  /**
   * The 72 x 48 picture before the title (the List beside the link preview, author round 11): the
   * link's own image, else its favicon drawn large; without it the row leads with the favicon.
   */
  readonly thumbs = input(false);
  readonly previewRequested = output<void>();
  private readonly previewRoute = inject(LinkPreviewRoute);
  /** "Open" from the actions menu: the link opens in a new tab. */
  readonly openRequested = output<void>();
  readonly favoriteToggled = output<void>();
  readonly editRequested = output<void>();
  /** "Move to folder…" from the actions menu. */
  readonly moveRequested = output<void>();
  /** "Remind me…" from the actions menu (#275). */
  readonly remindRequested = output<void>();
  /** "Share with highlights" from the actions menu; only offered for a link with highlights. */
  readonly shareHighlightsRequested = output<void>();
  /** "Create a rule for youtube.com…" from the actions menu (#398). */
  readonly ruleRequested = output<void>();
  /** The domain a rule for this link would match; `null` hides the menu item. */
  protected readonly ruleDomain = computed(() => normalizeRuleDomain(this.link().url));
  readonly deleteRequested = output<void>();

  /** A selection is in progress: a click toggles the link instead of opening it (#267). */
  readonly selecting = input(false);
  /** The link is picked for a bulk action. */
  readonly selected = input(false);
  /** Off while the page cannot select (the link preview split): no checkbox, not even on hover. */
  readonly selectable = input(true);
  /** The checkbox, a click while selecting, Space or a long press (phone) asks to toggle. */
  readonly selectToggled = output<LinkSelectToggle>();

  /** The checkbox is drawn from `selected`; the native toggle is cancelled and the page decides. */
  protected onCheckboxClick(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectToggled.emit({ range: event.shiftKey });
  }

  protected onLongPress(): void {
    if (this.viewport.compact()) {
      this.selectToggled.emit({ range: false });
    }
  }

  /** Space previews (where the page offers it, #553) or toggles the selection; M moves the link. */
  protected onKeydown(event: KeyboardEvent): void {
    const intent = linkKeyIntent(event);
    if (
      intent === LINK_KEY_INTENT.Toggle &&
      this.previewable() &&
      this.href() !== undefined &&
      !this.selecting() &&
      !event.shiftKey
    ) {
      // Space previews the link (#553); while selecting, and with Shift, it still selects.
      event.preventDefault();
      this.previewRequested.emit();
    } else if (intent === LINK_KEY_INTENT.Toggle) {
      event.preventDefault();
      this.selectToggled.emit({ range: event.shiftKey });
    } else if (intent === LINK_KEY_INTENT.Move) {
      event.preventDefault();
      this.moveRequested.emit();
    }
  }

  protected readonly href = computed(() => safeHref(this.link().url));
  protected readonly host = computed(() => linkHost(this.link().url));
  protected readonly letter = computed(() => siteLetter(this.link().url));
  protected readonly favicon = computed(() => ownImageUrl(this.link().faviconUrl));
  protected readonly image = computed(() => ownImageUrl(this.link().imageUrl) ?? '');
  /** "2 days ago", "Oct 28": when the link was saved (Headlines date column). */
  protected readonly saved = computed(() => {
    const created = this.link().createdAt;
    return created ? this.locale.formatSaved(created, this.now) : '';
  });
  protected readonly tags = computed(() => this.link().tags.slice(0, MAX_TAGS));
  /** The reminder chip (#275): its time, or "Due …" once it came. */
  protected readonly reminder = computed(() => {
    const at = this.link().remindAt;
    return at
      ? { text: this.reminders.chip(at, this.now), due: this.reminders.isDue(at, this.now) }
      : null;
  });

  protected open(event?: MouseEvent): void {
    if (this.selecting()) {
      // While selecting, the card toggles instead of opening.
      event?.preventDefault();
      this.selectToggled.emit({ range: event?.shiftKey ?? false });
      return;
    }
    if (this.previewable() && event && this.previewRoute.wantsPreview(this.link().url, event)) {
      event.preventDefault();
      this.previewRequested.emit();
      return;
    }
    if (this.href() !== undefined) {
      this.opened.emit();
    }
  }
}
