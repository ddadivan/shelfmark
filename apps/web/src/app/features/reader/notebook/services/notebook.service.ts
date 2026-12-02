import { Service, computed, signal } from '@angular/core';
import { NOTEBOOK_TAB } from '../models/notebook-tab.const';
import type { NotebookTab } from '../models/notebook-tab.type';
import type { FlashRequest } from '../models/flash-request.interface';
import type { ScrollRequest } from '../models/scroll-request.interface';

/**
 * The Notebook's UI state on the Link page (page-scoped, `provideLibraryPage()`): open or closed,
 * the tab, the highlight whose note is being edited and requests for the Reader to scroll to a
 * highlight or to flash a cited paragraph. The data is the `HighlightsStore`.
 */
@Service({ autoProvided: false })
export class NotebookService {
  readonly open = signal(false);
  readonly tab = signal<NotebookTab>(NOTEBOOK_TAB.Highlights);
  /** The highlight whose note editor is open. */
  readonly editingId = signal<string | null>(null);
  /** The Reader scrolls when this changes. */
  readonly scrollRequest = signal<ScrollRequest | null>(null);
  /** The Reader scrolls to a cited paragraph and flashes it when this changes. */
  readonly flashRequest = signal<FlashRequest | null>(null);
  /**
   * Where focus should go next: back to the Notebook button, into the panel (the active
   * highlight), or into the Ask composer.
   */
  readonly focusTarget = signal<'button' | 'panel' | 'composer' | null>(null);
  /** The Notebook shows its Ask tab. */
  readonly askActive = computed(() => this.open() && this.tab() === NOTEBOOK_TAB.Ask);
  private serial = 0;

  /**
   * `focus` 'panel' moves focus to the active highlight once the panel shows, 'composer' to the
   * Ask question field.
   */
  show(tab: NotebookTab = NOTEBOOK_TAB.Highlights, focus?: 'panel' | 'composer'): void {
    this.tab.set(tab);
    this.open.set(true);
    if (focus) {
      this.focusTarget.set(focus);
    }
  }

  /** `restoreFocus`: the close button was used, focus goes back to the Notebook button. */
  close(restoreFocus = false): void {
    this.open.set(false);
    this.editingId.set(null);
    if (restoreFocus) {
      this.focusTarget.set('button');
    }
  }

  toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.show();
    }
  }

  /** The head's Ask button and its ⋯ item: opens the Ask tab with the question field, or closes. */
  toggleAsk(): void {
    if (this.askActive()) {
      this.close(true);
    } else {
      this.show(NOTEBOOK_TAB.Ask, 'composer');
    }
  }

  setTab(tab: string): void {
    this.tab.set(
      Object.values(NOTEBOOK_TAB).find((value) => value === tab) ?? NOTEBOOK_TAB.Highlights,
    );
  }

  edit(id: string | null): void {
    this.editingId.set(id);
  }

  /** An Ask answer cited `¶block`: the Reader scrolls to that paragraph and flashes it. */
  flash(block: number): void {
    this.serial += 1;
    this.flashRequest.set({ block, serial: this.serial });
  }

  /** The Reader should scroll to this offset of the article text. */
  scrollTo(offset: number): void {
    this.serial += 1;
    this.scrollRequest.set({ offset, serial: this.serial });
  }
}
