import { computed, effect, inject, Injector, Service, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { CurrentUrl } from '../../../core/routing/current-url.service';
import { LinkPreviewService } from '../../link-preview/services/link-preview.service';
import { PREVIEW_MODE } from '../../link-preview/models/preview-mode.const';
import { PreviewReaderService } from '../../link-preview/services/preview-reader.service';
import { HighlightsStore } from '../../reader/highlights/services/highlights.store';
import { NOTEBOOK_TAB } from '../../reader/notebook/models/notebook-tab.const';
import { NotebookService } from '../../reader/notebook/services/notebook.service';
import { HIGHLIGHT_QUERY_PARAM } from '../models/highlight-query-param.const';
import { highlightIdOfUrl } from '../utils/highlight-id-of-url';

/**
 * "Open at this place" (Reader next): `?preview=<linkId>&highlight=<highlightId>` on a library
 * page opens the link in Reader (not Site), makes the highlight the active one and scrolls the
 * text to it; a highlight that is not in the current copy opens the Notebook on it instead. The
 * parameter is dropped once the Reader text and the link's highlights are there and it was used
 * (Back and a reload do not scroll again), also when the highlight no longer exists, the page has
 * no text, or no preview is open at all. Page-scoped (`provideLibraryPage`), the page injects it.
 */
@Service({ autoProvided: false })
export class OpenAtHighlight {
  private readonly router = inject(Router);
  // Looked up only once a URL asks for a highlight, so a page without one never needs them.
  private readonly injector = inject(Injector);
  private readonly url = inject(CurrentUrl).url;
  private readonly target = computed(() => highlightIdOfUrl(this.url()));
  private modeFor: string | null = null;

  constructor() {
    // Reader, once the link is known (the mode is kept per site).
    effect(() => {
      const target = this.target();
      if (target === null) {
        return;
      }
      const link = this.injector.get(LinkPreviewService).link();
      untracked(() => {
        if (link !== null && this.modeFor !== target) {
          this.modeFor = target;
          this.injector.get(PreviewReaderService).setMode(PREVIEW_MODE.Reader);
        }
      });
    });
    // The Reader text and the highlights of the link are in: go to it, then drop the parameter.
    effect(() => {
      const target = this.target();
      if (target === null) {
        return;
      }
      const linkId = this.injector.get(LinkPreviewService).currentId();
      if (linkId === null) {
        // No preview to open it in: nothing to wait for.
        untracked(() => void this.drop());
        return;
      }
      const highlights = this.injector.get(HighlightsStore);
      const reader = this.injector.get(PreviewReaderService);
      const ready =
        highlights.linkId() === linkId && highlights.canonical() !== null && !highlights.loading();
      // The page has no article text: there is no place to go to.
      const textless = reader.reading() && !reader.loading() && reader.article() === null;
      const placed = highlights.placed();
      if (!ready && !textless) {
        return;
      }
      untracked(() => {
        const found = ready ? placed.find((entry) => entry.highlight.id === target) : undefined;
        if (found) {
          const notebook = this.injector.get(NotebookService);
          highlights.setActive(target);
          if (found.range) {
            notebook.scrollTo(found.range.start);
          } else {
            notebook.show(NOTEBOOK_TAB.Highlights, 'panel');
          }
        }
        void this.drop();
      });
    });
  }

  private async drop(): Promise<void> {
    await this.router.navigate([], {
      queryParams: { [HIGHLIGHT_QUERY_PARAM]: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
