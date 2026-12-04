import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  HIGHLIGHT_ORIGIN,
  LINK_SHARE_PAGE_PREFIX,
  LINK_SHARE_LIMIT,
  type Highlight,
} from '@shelfmark/contracts';
import {
  BUTTON_VARIANT,
  ButtonComponent,
  CheckboxComponent,
  DialogComponent,
  injectDialogData,
  InputComponent,
  NOTICE_KIND,
  NoticeComponent,
  SettingsRowComponent,
  SwitchComponent,
  TOAST_KIND,
  ToastService,
  UiDialogRef,
  FluidHoverDirective,
} from '@shelfmark/ui';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../../../core/auth/auth.store';
import { copyText } from '../../../../../core/browser/copy-text';
import { FocusWhenDirective } from '../../../../../core/layout/directives/focus-when.directive';
import { Translate } from '../../../../../core/i18n/translate.service';
import { pluralKey } from '../../../../../core/i18n/plural-key';
import { PUBLIC_COLLECTION_ORIGIN } from '../../../../sharing/models/public-collection-origin.const';
import { DIGEST_API } from '../../../digest/models/digest-api.const';
import { HIGHLIGHTS_API } from '../../../highlights/models/highlights-api.const';
import { LINK_SHARE_FAILURE } from '../../models/link-share-failure.const';
import type { ShareHighlightsDialogData } from '../../models/share-highlights-dialog-data.interface';
import { LinkShareStore } from '../../services/link-share.store';
import { firstName } from '../../utils/first-name';

/**
 * Share an article with highlights (Reader next, `ShareDialog` and `SharePhone` boards, ADR 0063
 * section 4): pick the own passages (Select all), the switches Show my notes / Show my name (on) /
 * Show my digest (off, only when the article has a digest), the read-only link with Copy link, and
 * Stop sharing behind an inline confirmation. Nothing is public until "Create link"; from then on
 * every change is sent to the same link at once. Below 40em the dialog is a bottom sheet.
 */
@Component({
  selector: 'app-share-highlights-dialog',
  imports: [
    FluidHoverDirective,
    ButtonComponent,
    CheckboxComponent,
    DialogComponent,
    FocusWhenDirective,
    InputComponent,
    NoticeComponent,
    SettingsRowComponent,
    SwitchComponent,
    TranslocoPipe,
  ],
  templateUrl: './share-highlights-dialog.component.html',
  styleUrl: './share-highlights-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShareHighlightsDialogComponent {
  protected readonly BUTTON_VARIANT = BUTTON_VARIANT;
  protected readonly NOTICE_KIND = NOTICE_KIND;
  protected readonly LINK_SHARE_FAILURE = LINK_SHARE_FAILURE;
  protected readonly LINK_SHARE_LIMIT = LINK_SHARE_LIMIT;

  protected readonly data = injectDialogData<ShareHighlightsDialogData>();
  protected readonly store = inject(LinkShareStore);
  private readonly ref = inject<UiDialogRef>(UiDialogRef);
  private readonly highlightsApi = inject(HIGHLIGHTS_API);
  private readonly digestApi = inject(DIGEST_API);
  private readonly toasts = inject(ToastService);
  private readonly translate = inject(Translate);
  private readonly auth = inject(AuthStore);
  private readonly doc = inject(DOCUMENT);
  private readonly publicOrigin = inject(PUBLIC_COLLECTION_ORIGIN);

  private readonly linkField = viewChild<InputComponent>('linkField');

  protected readonly isDemo = computed(() => this.auth.user()?.isDemo ?? false);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  /** The person's own highlights of the article, in reading order. */
  protected readonly own = signal<readonly Highlight[]>([]);
  protected readonly hasDigest = signal(false);

  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly showNotes = signal(true);
  protected readonly showName = signal(true);
  protected readonly showDigest = signal(false);

  /** The stop question is showing in the footer. */
  protected readonly confirmingStop = signal(false);
  /** The Stop sharing button takes focus back after "Keep sharing". */
  protected readonly returnFocus = signal(false);
  /** The clipboard refused: the field is selected and a hint says how to copy. */
  protected readonly copyFailed = signal(false);
  /** The last change left no passage picked, so it was not sent. */
  protected readonly noPicks = computed(() => this.selected().size === 0);

  protected readonly allSelected = computed(
    () => this.own().length > 0 && this.selected().size === this.own().length,
  );
  protected readonly countKey = computed(() =>
    pluralKey('sharedHighlights.dialog.count', this.own().length),
  );
  protected readonly nameHint = computed(() =>
    firstName(this.auth.user()?.name) === ''
      ? this.translate.t('sharedHighlights.dialog.name.nobody')
      : firstName(this.auth.user()?.name),
  );
  protected readonly url = computed(() => {
    const token = this.store.token();
    return token === null ? '' : `${this.publicOrigin}${LINK_SHARE_PAGE_PREFIX}${token}`;
  });

  constructor() {
    void this.init();
  }

  protected async init(): Promise<void> {
    this.loading.set(true);
    this.loadFailed.set(false);
    const linkId = this.data.linkId;
    const [loaded, list, digest] = await Promise.all([
      this.store.load(linkId),
      firstValueFrom(this.highlightsApi.list(linkId)).catch(() => null),
      firstValueFrom(this.digestApi.get(linkId)).catch(() => null),
    ]);
    if (!loaded || list === null) {
      this.loadFailed.set(true);
      this.loading.set(false);
      return;
    }
    this.own.set(list.items.filter((item) => item.origin === HIGHLIGHT_ORIGIN.Own));
    this.hasDigest.set(digest !== null && digest.points.length > 0);
    this.syncFromShare();
    this.loading.set(false);
  }

  protected askStop(): void {
    this.returnFocus.set(false);
    this.confirmingStop.set(true);
  }

  /** Keep sharing, or Esc inside the question: back to the dialog, focus on Stop sharing. */
  protected cancelStop(event?: Event): void {
    if (!this.confirmingStop()) return;
    // Esc only withdraws the question; the dialog stays.
    event?.preventDefault();
    event?.stopPropagation();
    this.returnFocus.set(true);
    this.confirmingStop.set(false);
  }

  protected toggle(id: string, on: boolean): void {
    const next = new Set(this.selected());
    if (on) next.add(id);
    else next.delete(id);
    this.selected.set(next);
    void this.apply();
  }

  protected toggleAll(): void {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.own().map((item) => item.id)));
    void this.apply();
  }

  protected setNotes(on: boolean): void {
    this.showNotes.set(on);
    void this.apply();
  }

  protected setName(on: boolean): void {
    this.showName.set(on);
    void this.apply();
  }

  protected setDigest(on: boolean): void {
    this.showDigest.set(on);
    void this.apply();
  }

  /** "Create link": the first `PUT`. Nothing was public before. */
  protected async create(): Promise<void> {
    if (this.confirmingStop()) return;
    this.copyFailed.set(false);
    await this.send();
  }

  /** A change on a link that exists goes to the same link at once; before that it only stays here. */
  private async apply(): Promise<void> {
    if (this.confirmingStop() || !this.store.enabled() || this.noPicks()) return;
    await this.send();
  }

  private async send(): Promise<void> {
    const ok = await this.store.put({
      // Reading order, as the Notebook shows them.
      highlightIds: this.own()
        .map((item) => item.id)
        .filter((id) => this.selected().has(id)),
      showNotes: this.showNotes(),
      showName: this.showName(),
      showDigest: this.hasDigest() && this.showDigest(),
    });
    // Only a share that exists says what the picks were; a failed first Create keeps them.
    if (!ok && this.store.enabled()) this.syncFromShare();
  }

  /** The switches and picks show what the server has (a new share starts with every passage). */
  private syncFromShare(): void {
    const share = this.store.share();
    if (share?.enabled) {
      this.selected.set(new Set(share.highlightIds));
      this.showNotes.set(share.showNotes);
      this.showName.set(share.showName);
      this.showDigest.set(share.showDigest);
    } else {
      this.selected.set(new Set(this.own().map((item) => item.id)));
      this.showNotes.set(true);
      this.showName.set(true);
      this.showDigest.set(false);
    }
  }

  protected async copy(): Promise<void> {
    const url = this.url();
    if (url === '') return;
    if (await copyText(this.doc, url)) {
      this.copyFailed.set(false);
      this.toasts.show({
        kind: TOAST_KIND.Success,
        title: this.translate.t('sharedHighlights.dialog.copied'),
      });
    } else {
      this.copyFailed.set(true);
      this.linkField()?.select();
    }
  }

  protected async stop(): Promise<void> {
    if (await this.store.stop()) {
      this.toasts.show({
        kind: TOAST_KIND.Success,
        title: this.translate.t('sharedHighlights.dialog.stop.done'),
        detail: this.translate.t('sharedHighlights.dialog.stop.doneDetail'),
      });
      this.ref.close();
    } else {
      this.cancelStop();
    }
  }

  protected retry(): void {
    void this.init();
  }
}
