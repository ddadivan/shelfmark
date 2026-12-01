import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LINK_KIND, readerArticleText, SUMMARY_SOURCE } from '@shelfmark/contracts';
import {
  ButtonComponent,
  ICON_SIZE,
  IconComponent,
  ProgressBarComponent,
  ReaderComponent,
  ReducedMotion,
} from '@shelfmark/ui';
import { HighlightToolbarComponent } from '../../../reader/highlights/components/highlight-toolbar/highlight-toolbar.component';
import { ArticleAskStore } from '../../../reader/ask/services/article-ask.store';
import { DigestActionsService } from '../../../reader/digest/services/digest-actions.service';
import { HighlightSelectionService } from '../../../reader/highlights/services/highlight-selection.service';
import { HighlightsStore } from '../../../reader/highlights/services/highlights.store';
import { NotebookService } from '../../../reader/notebook/services/notebook.service';
import { linkHost, ownImageUrl, siteColour, siteLetter } from '../../../links/utils/link-view';
import { SITE_COLOURS } from '../../../links/models/site-colours.const';
import { LinkPreviewService } from '../../services/link-preview.service';
import { PreviewReaderService } from '../../services/preview-reader.service';

/** How many frames a scroll to a highlight waits for its mark to be drawn (about half a second). */
const SCROLL_MARK_FRAMES = 30;

/**
 * Reader on the Link page (Shelf `01-library.html`): the article as clean text with the summary on
 * top, or, for a page without article text, the link's own picture, its description (the summary)
 * and the person's note with "Open <site>". The reading settings and the scroll progress go to
 * `PreviewReaderService`.
 */
@Component({
  selector: 'app-preview-reader',
  imports: [
    TranslocoPipe,
    ButtonComponent,
    HighlightToolbarComponent,
    IconComponent,
    ProgressBarComponent,
    ReaderComponent,
  ],
  templateUrl: './preview-reader.component.html',
  styleUrl: './preview-reader.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Alt+Shift+H: keyboard users reach the selection toolbar from the text.
  host: { '(keydown.alt.shift.h)': 'toolbar()?.focus()' },
})
export class PreviewReaderComponent {
  protected readonly preview = inject(LinkPreviewService);
  protected readonly reader = inject(PreviewReaderService);
  protected readonly ICON_SIZE = ICON_SIZE;
  protected readonly highlights = inject(HighlightsStore);
  protected readonly selection = inject(HighlightSelectionService);
  private readonly notebook = inject(NotebookService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly motion = inject(ReducedMotion);
  private readonly articleAsk = inject(ArticleAskStore);
  private readonly digest = inject(DigestActionsService);
  private readonly view = viewChild(ReaderComponent);
  protected readonly toolbar = viewChild(HighlightToolbarComponent);

  protected readonly site = computed(() => {
    const link = this.preview.link();
    return link ? linkHost(link.url) : '';
  });
  protected readonly letter = computed(() => {
    const link = this.preview.link();
    return link ? siteLetter(link.url) : '';
  });
  protected readonly colour = computed(() => {
    const link = this.preview.link();
    return link ? siteColour(link.url, SITE_COLOURS) : undefined;
  });
  protected readonly favicon = computed(() => ownImageUrl(this.preview.link()?.faviconUrl ?? null));
  protected readonly image = computed(() => ownImageUrl(this.preview.link()?.imageUrl ?? null));
  protected readonly imageRatio = computed(() =>
    this.preview.link()?.kind === LINK_KIND.Video ? '16 / 9' : '4 / 3',
  );
  /** The summary was written by AI (the spark mark, `ai.disclaimer`). */
  protected readonly aiSummary = computed(
    () => this.preview.link()?.summarySource === SUMMARY_SOURCE.Ai,
  );

  /**
   * Scrolls the text to the active highlight once its mark is drawn: the mark is looked for on
   * each frame for a short while (the marks follow the highlights list, which may land after
   * the request), then the leaf is the fallback.
   * TODO(libs/ui): `ReaderComponent.scrollToOffset` scrolls to a text leaf, a `display: contents`
   * element without a box, so on its own it does nothing; the fix is in progress
   * (`redesign/shelf-reader-scroll-fix`). Drop this mark lookup once it lands.
   */
  private scrollToHighlight(offset: number): void {
    const id = this.highlights.activeId();
    const attempt = (framesLeft: number): void => {
      const mark =
        id === null
          ? null
          : this.host.querySelector<HTMLElement>(`mark[data-mark-id="${CSS.escape(id)}"]`);
      if (mark) {
        mark.scrollIntoView({
          block: 'center',
          behavior: this.motion.reduced() ? 'auto' : 'smooth',
        });
      } else if (framesLeft > 0) {
        requestAnimationFrame(() => attempt(framesLeft - 1));
      } else {
        this.view()?.scrollToOffset(offset);
      }
    };
    afterNextRender(() => attempt(SCROLL_MARK_FRAMES), { injector: this.injector });
  }

  constructor() {
    // A new link starts at the top of its text.
    effect(() => {
      this.preview.currentId();
      untracked(() => this.view()?.scrollToStart());
    });
    // The Ask chat and the Digest belong to the link on screen (a switch starts them afresh).
    effect(() => {
      const id = this.preview.currentId();
      untracked(() => {
        this.articleAsk.bind(id);
        this.digest.bind(id);
      });
    });
    // The highlights of the link on screen, against the canonical text of its stored copy.
    effect(() => {
      const id = this.preview.currentId();
      const article = this.reader.article();
      untracked(() => {
        this.selection.clear();
        if (id === null || article === null) {
          this.highlights.clear();
        } else {
          this.highlights.load(id, readerArticleText(article));
        }
      });
    });
    // The copy turned out stale on a highlight: read the article again.
    effect(() => {
      if (this.highlights.staleSerial() > 0) {
        untracked(() => this.reader.reloadArticle());
      }
    });
    // An Ask answer cited `¶N`: scroll to that paragraph and flash it.
    effect(() => {
      const request = this.notebook.flashRequest();
      if (request) {
        untracked(() => this.view()?.flash(request.block - 1));
      }
    });
    // A highlight chosen in the Notebook or opened from another page: scroll the article to it.
    effect(() => {
      const request = this.notebook.scrollRequest();
      if (request) {
        untracked(() => this.scrollToHighlight(request.offset));
      }
    });
  }
}
