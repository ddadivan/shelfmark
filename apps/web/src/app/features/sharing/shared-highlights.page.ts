import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { isHttpUrl } from '@shelfmark/contracts';
import {
  AvatarComponent,
  BUTTON_SIZE,
  BUTTON_VARIANT,
  ButtonComponent,
  EmptyStateComponent,
  FaviconComponent,
  HIGHLIGHT_CARD_VARIANT,
  HighlightCardComponent,
  LogoComponent,
  NOTICE_KIND,
  NoticeComponent,
  PanelComponent,
} from '@shelfmark/ui';
import { AuthStore } from '../../core/auth/auth.store';
import { ViewportService } from '../../core/layout/viewport.service';
import { LocaleService } from '../../core/i18n/locale.service';
import { pluralKey } from '../../core/i18n/plural-key';
import { SIGN_IN_QUERY } from '../../core/auth/models/sign-in-query.const';
import { APP_PATH } from '../../models/app-path.const';
import { digestTitleKey } from '../reader/digest/utils/digest-title-key';
import { PendingSharedSave } from './services/pending-shared-save.service';
import { SharedHighlightsStore } from './services/shared-highlights.store';
import { SharedSave } from './services/shared-save.service';
import { sharedHighlightsFavicon } from './utils/shared-highlights-favicon';

const ROBOTS = { name: 'robots', content: 'noindex, nofollow' } as const;

/**
 * A shared article for anyone with the link (`/s/:token`, `SharePage` and `SharePhone` boards,
 * ADR 0063 sections 4 and 6): outside the app shell, no guard, `noindex`. It shows only what the
 * share allows, the picked passages, the notes while the owner shows them, the first name, the
 * Digest, and a link to the original, never the saved copy. "Save to my shelf" saves it into
 * Unsorted with the passages as copies "from <name>"; a guest signs in first and the save follows
 * (`PendingSharedSave`). Any miss is the same "This link is no longer shared".
 */
@Component({
  selector: 'app-shared-highlights-page',
  imports: [
    AvatarComponent,
    ButtonComponent,
    EmptyStateComponent,
    FaviconComponent,
    HighlightCardComponent,
    LogoComponent,
    NoticeComponent,
    PanelComponent,
    RouterLink,
    TranslocoPipe,
  ],
  providers: [SharedHighlightsStore],
  templateUrl: './shared-highlights.page.html',
  styleUrl: './shared-highlights.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class SharedHighlightsPage {
  protected readonly BUTTON_VARIANT = BUTTON_VARIANT;
  protected readonly NOTICE_KIND = NOTICE_KIND;
  protected readonly CARD_VARIANT = HIGHLIGHT_CARD_VARIANT;
  protected readonly shelfHref = `/${APP_PATH.Links}`;
  protected readonly signInHref = `/${APP_PATH.SignIn}`;
  protected readonly aboutHref = `/${APP_PATH.About}`;

  /** The token from the route (`withComponentInputBinding`). */
  readonly token = input.required<string>();

  protected readonly store = inject(SharedHighlightsStore);
  protected readonly saver = inject(SharedSave);
  private readonly auth = inject(AuthStore);
  private readonly pending = inject(PendingSharedSave);
  private readonly router = inject(Router);
  private readonly locale = inject(LocaleService);
  private readonly transloco = inject(TranslocoService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  protected readonly phone = inject(ViewportService).phone;
  /** 44px targets on a phone. */
  protected readonly size = computed(() => (this.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Md));
  protected readonly signedIn = computed(() => this.auth.user() !== null);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  /** This page was saved in this tab (by its button or after the sign-in). */
  protected readonly saved = computed(() => this.saver.result()?.token === this.token());

  /** The original address, only when it is a plain http(s) one. */
  protected readonly originalHref = computed(() => {
    const url = this.store.page()?.link.url;
    return url !== undefined && isHttpUrl(url) ? url : undefined;
  });
  protected readonly favicon = computed(() =>
    sharedHighlightsFavicon(this.store.page()?.link.faviconPath ?? null),
  );
  protected readonly letter = computed(
    () => this.store.page()?.link.host.charAt(0).toUpperCase() ?? '',
  );
  protected readonly countKey = computed(() =>
    pluralKey('sharedHighlights.page.count', this.store.page()?.items.length ?? 0),
  );
  protected readonly digestTitleKey = computed(() => {
    const digest = this.store.page()?.digest;
    return digest ? digestTitleKey(digest.kind) : '';
  });
  protected readonly when = computed(() => {
    // Re-read on a language switch.
    this.lang();
    const page = this.store.page();
    return page ? this.locale.formatDate(page.updatedAt) : '';
  });

  constructor() {
    void this.auth.ensureLoaded();
    this.meta.updateTag(ROBOTS);
    const appName = this.title.getTitle();
    effect(() => {
      const token = this.token();
      untracked(() => void this.load(token));
    });
    effect(() => {
      const heading = this.store.page()?.link.title;
      if (heading !== undefined) {
        this.title.setTitle(
          this.transloco.translate('library.pageTitle.page', { page: heading, app: appName }),
        );
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.meta.removeTag(`name="${ROBOTS.name}"`);
      this.title.setTitle(appName);
    });
  }

  /** Loads the page, then finishes the save a guest asked for before signing in. */
  private async load(token: string): Promise<void> {
    await this.store.load(token);
    if (this.pending.token() === token && this.store.page() !== null) {
      await this.pending.resume(this.store.page()?.sharedBy ?? null);
    }
  }

  protected async save(): Promise<void> {
    if (this.signedIn()) {
      await this.saver.save(this.token(), this.store.page()?.sharedBy ?? null);
      return;
    }
    // A guest signs in first; the save runs once, right after.
    this.pending.remember(this.token());
    await this.router.navigate([`/${APP_PATH.SignIn}`], {
      queryParams: { [SIGN_IN_QUERY.ReturnUrl]: `/${APP_PATH.SharedHighlights}/${this.token()}` },
    });
  }

  protected retry(): void {
    void this.load(this.token());
  }

  /** "Sam: this is what happened…" (the note, with the first name when the page shows it). */
  protected noteOf(note: string | null): string | null {
    const name = this.store.page()?.sharedBy;
    if (note === null) return null;
    return name ? this.transloco.translate('sharedHighlights.page.note', { name, note }) : note;
  }
}
