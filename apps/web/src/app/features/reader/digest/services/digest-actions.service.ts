import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Service } from '@angular/core';
import { DIGEST_KIND, HIGHLIGHT_ORIGIN, type Highlight } from '@shelfmark/contracts';
import { DialogService, TOAST_KIND, ToastService } from '@shelfmark/ui';
import { copyText } from '../../../../core/browser/copy-text';
import { listenBeforeUnload } from '../../../../core/browser/listen-before-unload';
import { Translate } from '../../../../core/i18n/translate.service';
import { HighlightsStore } from '../../highlights/services/highlights.store';
import { NOTEBOOK_TAB } from '../../notebook/models/notebook-tab.const';
import { NotebookService } from '../../notebook/services/notebook.service';
import type { DigestDiscard } from '../models/digest-discard.interface';
import { DIGEST_LOAD_STATE } from '../models/digest-load-state.const';
import { digestAsText } from '../utils/digest-as-text';
import { digestTitleKey } from '../utils/digest-title-key';
import { DigestStore } from './digest.store';

/**
 * What the buttons of the Digest tab do besides the store's own changes: Draft with AI (asks
 * first when it would replace points that are not saved yet), Save to card (a failure says so
 * with Try again and keeps the editor), Copy as text and "Add to digest" from a highlight's menu.
 */
@Service({ autoProvided: false })
export class DigestActionsService {
  private readonly doc = inject(DOCUMENT);
  private readonly store = inject(DigestStore);
  private readonly highlights = inject(HighlightsStore);
  private readonly notebook = inject(NotebookService);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly translate = inject(Translate);

  constructor() {
    // Closing or reloading the tab asks the browser's own prompt while points are unsaved.
    listenBeforeUnload(() => this.store.unsaved());
    // Leaving the page (another route) lets go of the editor like a switch: the toast offers Save.
    inject(DestroyRef).onDestroy(() => {
      this.bind(null);
    });
  }

  /** "Draft with AI" / "Draft again"; answers whether points arrived. */
  async draft(): Promise<boolean> {
    if (!this.store.canDraft()) {
      return false;
    }
    if (this.store.filled() > 0 && this.store.dirty()) {
      const replace = await this.dialogs.confirm({
        title: this.translate.t('digest.replace.title'),
        message: this.translate.t('digest.replace.message'),
        confirmLabel: this.translate.t('digest.replace.confirm'),
        cancelLabel: this.translate.t('digest.replace.cancel'),
        focusCancel: true,
      });
      if (!replace) {
        return false;
      }
    }
    return this.store.draft();
  }

  /**
   * The Digest follows the link on screen. Unsaved points of the link just left are not kept, which
   * a toast says, with Save to keep them after all (the lighter way: nothing blocks the switch).
   */
  bind(linkId: string | null): void {
    const lost = this.store.bind(linkId);
    if (lost) {
      this.offerSave(lost);
    }
  }

  /** "Save to card"; a failure keeps the editor and offers Try again. */
  async save(): Promise<boolean> {
    if (this.store.filled() === 0 && this.store.saved() !== null && this.store.canSave()) {
      // No point left: saving removes the stored Digest and the quotes ticked in it.
      const remove = await this.dialogs.confirm({
        title: this.translate.t('digest.remove.title'),
        message: this.translate.t('digest.remove.message'),
        confirmLabel: this.translate.t('digest.remove.confirm'),
        cancelLabel: this.translate.t('digest.remove.cancel'),
        destructive: true,
      });
      if (!remove) {
        return false;
      }
    }
    const saved = await this.store.save();
    if (!saved && this.store.canSave()) {
      this.toasts.show({
        kind: TOAST_KIND.Danger,
        title: this.translate.t('digest.saveFailed'),
        action: { label: this.translate.t('digest.retry'), run: () => void this.save() },
      });
    }
    return saved;
  }

  /** "Copy as text": the points and the ticked quotes. */
  async copyAsText(): Promise<void> {
    const quoted = new Set(this.store.quoteIds());
    const quotes = this.highlights
      .items()
      .filter((item) => quoted.has(item.id))
      .map((item) => item.text);
    const kind = this.store.kind();
    const label = this.translate.t(digestTitleKey(kind));
    const goal = this.store.goal().trim();
    const text = digestAsText({
      heading: kind === DIGEST_KIND.Goal && goal !== '' ? `${label}: ${goal}` : label,
      points: this.store.points(),
      quotes,
      quotesHeading: this.translate.t('digest.quotes.heading'),
    });
    if (text === '') {
      return;
    }
    const done = await copyText(this.doc, text);
    this.toasts.show({
      kind: done ? TOAST_KIND.Success : TOAST_KIND.Danger,
      title: this.translate.t(done ? 'notebook.copy.done' : 'notebook.copy.failed'),
    });
  }

  /** "Add to digest" in a highlight's menu: its passage is ticked in the Digest. */
  async addQuote(highlight: Highlight): Promise<void> {
    if (highlight.origin !== HIGHLIGHT_ORIGIN.Own) {
      return;
    }
    // The stored Digest is read first, or it would replace the tick when it arrives.
    await this.store.ensureLoaded();
    if (this.store.load() !== DIGEST_LOAD_STATE.Ready) {
      this.toasts.show({ kind: TOAST_KIND.Danger, title: this.translate.t('digest.loadFailed') });
      return;
    }
    if (!this.store.addQuote(highlight.id)) {
      this.toasts.show({ kind: TOAST_KIND.Warn, title: this.translate.t('digest.quotes.full') });
      return;
    }
    this.toasts.show({
      kind: TOAST_KIND.Success,
      title: this.translate.t('digest.quotes.added'),
      action: {
        label: this.translate.t('articleAsk.digest.view'),
        run: () => this.notebook.setTab(NOTEBOOK_TAB.Digest),
      },
    });
  }

  private offerSave(lost: DigestDiscard): void {
    this.toasts.show({
      kind: TOAST_KIND.Warn,
      title: this.translate.t('digest.discarded'),
      action: {
        label: this.translate.t('digest.discardedSave'),
        run: () =>
          void this.store.saveDiscarded(lost).then((saved) =>
            this.toasts.show({
              kind: saved ? TOAST_KIND.Success : TOAST_KIND.Danger,
              title: this.translate.t(saved ? 'digest.discardedSaved' : 'digest.saveFailed'),
            }),
          ),
      },
    });
  }
}
