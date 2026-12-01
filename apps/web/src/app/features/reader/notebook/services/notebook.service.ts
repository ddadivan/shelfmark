import { Service, signal } from '@angular/core';
import { NOTEBOOK_TAB } from '../models/notebook-tab.const';
import type { NotebookTab } from '../models/notebook-tab.type';
import type { ScrollRequest } from '../models/scroll-request.interface';

/**
 * The Notebook's UI state on the Link page (page-scoped, `provideLibraryPage()`): open or closed,
 * the tab, the highlight whose note is being edited and a request for the Reader to scroll to a
 * highlight. The data is the `HighlightsStore`.
 */
@Service({ autoProvided: false })
export class NotebookService {
  readonly open = signal(false);
  readonly tab = signal<NotebookTab>(NOTEBOOK_TAB.Highlights);
  /** The highlight whose note editor is open. */
  readonly editingId = signal<string | null>(null);
  /** The Reader scrolls when this changes. */
  readonly scrollRequest = signal<ScrollRequest | null>(null);
  private serial = 0;

  show(tab: NotebookTab = NOTEBOOK_TAB.Highlights): void {
    this.tab.set(tab);
    this.open.set(true);
  }

  close(): void {
    this.open.set(false);
    this.editingId.set(null);
  }

  toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.show();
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

  /** The Reader should scroll to this offset of the article text. */
  scrollTo(offset: number): void {
    this.serial += 1;
    this.scrollRequest.set({ offset, serial: this.serial });
  }
}
