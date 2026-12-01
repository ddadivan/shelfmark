import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  computed,
  input,
  output,
  signal,
  effect,
  untracked,
} from '@angular/core';
import { THEME } from '../../models/theme/models/theme.const';
import { ReducedMotion } from '../../services/motion';
import { FaviconComponent } from '../favicon/favicon.component';
import { IconComponent } from '../icon/icon.component';
import { ICON_SIZE } from '../icon/models/icon-size.const';
import { READER_FONT } from './models/reader-font.const';
import type { ReaderFont } from './models/reader-font.type';
import { READER_LINE_WIDTH } from './models/reader-line-width.const';
import type { ReaderLineWidth } from './models/reader-line-width.type';
import { READER_LINE_SPACING } from './models/reader-line-spacing.const';
import type { ReaderLineSpacing } from './models/reader-line-spacing.type';
import { READER_TEXT_SIZE } from './models/reader-text-size.const';
import { READER_THEME } from './models/reader-theme.const';
import type { ReaderTheme } from './models/reader-theme.type';
import { READER_VIEW_BLOCK } from './models/reader-block-kind.const';
import type { ReaderLeaf } from './models/reader-leaf.interface';
import type { ReaderMarginNote } from './models/reader-margin-note.interface';
import type { ReaderMarkActivation } from './models/reader-mark-activation.interface';
import type { ReaderMark } from './models/reader-mark.interface';
import type { ReaderSelectionRect } from './models/reader-selection-rect.interface';
import type { ReaderSelection } from './models/reader-selection.interface';
import type { ReaderViewBlock } from './models/reader-view-block.interface';
import { markSpans, normalizeMarks } from './reader-marks';
import { MARK_ID_ATTRIBUTE } from './models/mark-id-attribute.const';
import { leafAtOffset, rangeAtOffset, rangeToOffsets } from './reader-selection';
import { ReaderSpansComponent } from './reader-spans/reader-spans.component';
import { readerLeafKey, readerViewLeaves, readerViewText } from './reader-text';

let nextId = 0;

/** Class of a block while it flashes (`flash()`); removed when the animation ends. */
const FLASH_CLASS = 'ui-reader__flash';
/** The flash is cleaned up after this long even when no `animationend` came (reduced motion). */
const FLASH_CLEANUP_MS = 2400;
/** Reduced motion: class of the static sage background that replaces the animation. */
const FLASH_STATIC_CLASS = 'ui-reader__flash--static';
/** Reduced motion: how long the static sage background stays on the cited block. */
const FLASH_STATIC_MS = 2000;
/** A selection is reported this long after the last change (and once the pointer is up). */
const SELECTION_DEBOUNCE_MS = 120;
const EMPTY_LEAF: ReaderLeaf = { start: null, spans: [] };

/**
 * An article as clean text (Shelf ReaderView, the Reader mode of the Link page). The host is the
 * scroll area: a 2px progress line sticks to its top and `progressed` reports the share read
 * (0 to 1) as the person scrolls. Then an optional muted `notice`, the site with its favicon, the
 * title (`display` in the reading font), the `meta` line (author, date, reading time), the
 * `summary` slot, an optional `image` (the page's picture when it has no text), the `blocks`
 * (headings, paragraphs, lists, quotes, code, images with captions; plain text by interpolation,
 * never HTML) and the default slot (the note, an Open button).
 *
 * Reading settings come in as `textSize` (px, 14 to 24), `font`, `lineSpacing`, `width` and
 * `theme`; they only change custom properties, so the text reflows in place. A `theme` is a fixed
 * palette whatever the app theme: the host takes `data-theme` light or dark (the global token
 * rules then give every token inside, summary and note included, that theme's value) and
 * `data-reader-theme`, which swaps page, text and muted text for Sepia and Black. Without a theme
 * the reader follows the app. All text comes in through inputs. The host is a focusable `region`
 * named by the title, so the keyboard can scroll it; a wide code block scrolls on its own and is
 * focusable too.
 *
 * **Highlights (Reader next, ADR 0063).** `marks` are drawn as sage `<mark>`s over ranges of the
 * article text (`readerViewText(blocks).text`: the text leaves joined by newlines, the text the
 * contracts' `readerArticleText` defines); a mark with a `note` has a dotted underline, the
 * `active` one a solid underline. `notes` hang in the right margin beside their block from a
 * reader 80rem wide and sit below the block on narrower ones. When the person selects article
 * text the reader reports it through `selected` (offsets, text and the selection's viewport box
 * for `ui-selection-toolbar`) once the pointer is up, and `selectionCleared` when it goes; a
 * click on a mark emits `markActivated`. `flash(blockIndex)` scrolls to a cited block and flashes
 * it sage once (a static sage background for about 2 s under reduced motion); `scrollToOffset()`
 * and `scrollToMark(id)` scroll to a highlight. Marks are not focusable: the Notebook list is the keyboard path to a highlight.
 * TODO(hl-foundation): offsets come from `readerViewText()`, a copy of the canonical text rules;
 * switch to the contracts function once it exists.
 */
@Component({
  selector: 'ui-reader',
  imports: [FaviconComponent, IconComponent, NgTemplateOutlet, ReaderSpansComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ui-reader',
    '[style.--ui-reader-size]': 'sizeRem()',
    '[attr.data-font]': 'font()',
    '[attr.data-width]': 'width()',
    '[attr.data-spacing]': 'lineSpacing()',
    '[attr.data-theme]': 'baseTheme()',
    '[attr.data-reader-theme]': 'theme()',
    // The host is the scroll area: keyboard users reach it to scroll, named by the title.
    role: 'region',
    tabindex: '0',
    '[attr.aria-labelledby]': 'titleId',
    '(scroll)': 'onScroll()',
    '(pointerdown)': 'onPointerDown()',
    '(click)': 'onClick($event)',
  },
  templateUrl: './reader.component.html',
  styleUrl: './reader.component.scss',
})
export class ReaderComponent {
  protected readonly ICON_SIZE = ICON_SIZE;
  protected readonly BLOCK = READER_VIEW_BLOCK;
  /** The site name above the title (`angular.dev`). */
  readonly site = input('');
  readonly faviconSrc = input<string>();
  readonly faviconLetter = input<string>();
  readonly faviconColour = input<string>();
  /** The article title. */
  readonly heading = input.required<string>();
  /** "Angular team · 2 Oct 2026 · 5 min read"; nothing when empty. */
  readonly meta = input('');
  /** One muted line above the article ("This page has no article text…"). */
  readonly notice = input('');
  /** A picture under the meta line (same-origin URL); decorative. */
  readonly image = input<string | null>(null);
  /** Aspect ratio of `image`, `16 / 9` by default. */
  readonly imageRatio = input('16 / 9');
  readonly blocks = input<readonly ReaderViewBlock[]>([]);
  /** Link text of an image placeholder ("Open original"): page pictures cannot load (CSP). */
  readonly openOriginalLabel = input('');
  /** Visually hidden hint after every link in the text ("opens in a new tab"). */
  readonly newTabLabel = input('');
  /** Accessible name of a scrollable table ("Table"). */
  readonly tableLabel = input('');
  /** Body text size in px, clamped to 14 to 24 (18 by default). */
  readonly textSize = input<number>(READER_TEXT_SIZE.Default);
  readonly font = input<ReaderFont>(READER_FONT.Sans);
  readonly lineSpacing = input<ReaderLineSpacing>(READER_LINE_SPACING.Normal);
  readonly width = input<ReaderLineWidth>(READER_LINE_WIDTH.Normal);
  /** A fixed page palette, or `null` to follow the app theme. */
  readonly theme = input<ReaderTheme | null>(null);
  /** The highlights to draw, as ranges of the article text. */
  readonly marks = input<readonly ReaderMark[]>([]);
  /** Notes shown beside their block (margin from 80rem, below it narrower). */
  readonly notes = input<readonly ReaderMarginNote[]>([]);
  /** Visually hidden name read before each note ("Note"). */
  readonly noteLabel = input('');
  /** Share of the text scrolled past, 0 to 1 (at most once per frame). */
  readonly progressed = output<number>();
  /** The person selected article text (reported once the pointer is up). */
  readonly selected = output<ReaderSelection>();
  /** The selection is gone (collapsed, or moved out of the article). */
  readonly selectionCleared = output<void>();
  /** A mark was clicked: its id and box. */
  readonly markActivated = output<ReaderMarkActivation>();

  /**
   * The accessible name of every block that is a table: "Table" for a lone one, "Table 1",
   * "Table 2" when there are several, so the scrollable regions are distinct landmarks.
   */
  protected readonly tableLabels = computed(() => {
    const blocks = this.blocks();
    const tables = blocks.filter((block) => block.kind === READER_VIEW_BLOCK.Table).length;
    let seen = 0;
    return blocks.map((block) => {
      if (block.kind !== READER_VIEW_BLOCK.Table) return null;
      seen += 1;
      return tables > 1 ? `${this.tableLabel()} ${seen}` : this.tableLabel();
    });
  });

  /** The article text and its segments (what marks and selections are offsets into). */
  private readonly viewText = computed(() => readerViewText(this.blocks()));

  /** Every text leaf by block and path, cut at the marks. */
  private readonly leaves = computed(() => {
    const marks = normalizeMarks(this.marks());
    const starts = new Map(
      this.viewText().segments.map((segment) => [
        readerLeafKey(segment.blockIndex, segment.path),
        segment.start,
      ]),
    );
    const map = new Map<string, ReaderLeaf>();
    for (const leaf of readerViewLeaves(this.blocks())) {
      const key = readerLeafKey(leaf.blockIndex, leaf.path);
      const start = starts.get(key) ?? null;
      map.set(key, {
        start,
        spans: start === null ? leaf.spans : markSpans(leaf.spans, start, marks),
      });
    }
    return map;
  });

  private readonly notesByBlock = computed(() => {
    const map = new Map<number, ReaderMarginNote[]>();
    for (const note of this.notes()) {
      if (note.text !== '') {
        map.set(note.blockIndex, [...(map.get(note.blockIndex) ?? []), note]);
      }
    }
    return map;
  });

  protected readonly sizeRem = computed(() => {
    const size = Number.isFinite(this.textSize()) ? this.textSize() : READER_TEXT_SIZE.Default;
    const clamped = Math.min(READER_TEXT_SIZE.Max, Math.max(READER_TEXT_SIZE.Min, size));
    return `${clamped / 16}rem`;
  });
  /** The app theme whose tokens the fixed palette starts from. */
  protected readonly baseTheme = computed(() => {
    switch (this.theme()) {
      case READER_THEME.Light:
      case READER_THEME.Sepia:
        return THEME.Light;
      case READER_THEME.Dark:
      case READER_THEME.Black:
        return THEME.Dark;
      default:
        return null;
    }
  });

  /** Id of the title that names the scroll region. */
  protected readonly titleId = `ui-reader-title-${nextId++}`;
  protected readonly progress = signal(0);
  /** A picture that failed to load is left out. */
  protected readonly imageFailed = signal<string | null>(null);
  /** The pointer is down in the reader: a selection in progress is not reported yet. */
  protected pointerDown = false;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  private readonly motion = inject(ReducedMotion);
  private frame = 0;
  private selectionTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly flashTimers = new Set<ReturnType<typeof setTimeout>>();
  /**
   * The reported selection (offsets, text and last box), `null` when there is none. No Range is
   * kept: a stored one goes stale when the DOM is redrawn, so the box is read from the live
   * selection each time.
   */
  private active: {
    start: number;
    end: number;
    text: string;
    /** The last box reported, to emit only a changed one. */
    rect: ReaderSelectionRect;
    /** The selection is scrolled out of the visible area (selectionCleared was emitted). */
    hidden: boolean;
  } | null = null;

  constructor() {
    const check = (): void => this.scheduleSelectionCheck();
    const release = (): void => {
      if (this.pointerDown) {
        this.pointerDown = false;
        this.scheduleSelectionCheck();
      }
    };
    const lostFocus = (): void => release();
    const view = this.doc.defaultView;
    this.doc.addEventListener('selectionchange', check);
    view?.addEventListener('blur', lostFocus);
    this.doc.addEventListener('pointerup', release);
    this.doc.addEventListener('pointercancel', release);
    // Marks are redrawn: report the old selection gone, then look again, so a selection that is
    // still live is reported against the redrawn DOM.
    effect(() => {
      this.marks();
      untracked(() => {
        this.clearSelection();
        this.scheduleSelectionCheck();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      clearTimeout(this.selectionTimer);
      this.flashTimers.forEach((timer) => clearTimeout(timer));
      view?.removeEventListener('blur', lostFocus);
      this.doc.removeEventListener('selectionchange', check);
      this.doc.removeEventListener('pointerup', release);
      this.doc.removeEventListener('pointercancel', release);
    });
  }

  /** Back to the top (a new article). */
  scrollToStart(): void {
    this.host.nativeElement.scrollTop = 0;
    this.progress.set(0);
  }

  /**
   * Scrolls to a top-level block (0-based) and flashes it sage once: the place an Ask answer cites
   * as "¶N". Under reduced motion the scroll is instant and the block gets a static sage
   * background for about 2 s. Returns false when there is no such block.
   */
  flash(blockIndex: number): boolean {
    if (!Number.isInteger(blockIndex) || blockIndex < 0) {
      return false;
    }
    const block = this.host.nativeElement.querySelector<HTMLElement>(
      `[data-block="${blockIndex}"]`,
    );
    if (!block) {
      return false;
    }
    this.scrollTo(block);
    block.classList.remove(FLASH_CLASS, FLASH_STATIC_CLASS);
    const reduced = this.motion.reduced();
    // Restart the animation when the same block is flashed twice in a row.
    void block.offsetWidth;
    block.classList.add(FLASH_CLASS);
    if (reduced) {
      block.classList.add(FLASH_STATIC_CLASS);
    }
    const done = (): void => block.classList.remove(FLASH_CLASS, FLASH_STATIC_CLASS);
    block.addEventListener('animationend', done, { once: true });
    const timer = setTimeout(
      () => {
        this.flashTimers.delete(timer);
        block.removeEventListener('animationend', done);
        done();
      },
      reduced ? FLASH_STATIC_MS : FLASH_CLEANUP_MS,
    );
    this.flashTimers.add(timer);
    return true;
  }

  /**
   * Scrolls the reader to the text at an offset of the article text (a highlight picked in the
   * Notebook). The target is the rendered node: the `<mark>` when the offset is inside one, else
   * the character's box, else its block (the text leaf has no box of its own). The line lands a
   * fifth of the way down the reader. Instant under reduced motion, smooth otherwise. Returns
   * false when the offset is outside the article text.
   */
  scrollToOffset(offset: number): boolean {
    const root = this.host.nativeElement;
    const range = rangeAtOffset(root, offset);
    if (!range) {
      return false;
    }
    const node = range.startContainer.parentElement;
    const mark = node?.closest<HTMLElement>(`[${MARK_ID_ATTRIBUTE}]`) ?? null;
    let rect = mark?.getBoundingClientRect() ?? this.rangeRect(range);
    if (rect.height === 0 && rect.width === 0) {
      const block = node?.closest<HTMLElement>('[data-block]') ?? node;
      rect = block?.getBoundingClientRect() ?? rect;
    }
    this.scrollToRect(rect);
    return true;
  }

  /**
   * Scrolls to a highlight by its mark id (the first piece of it when a link or style split it).
   * Returns false when no such highlight is drawn.
   */
  scrollToMark(id: string): boolean {
    const marks = this.host.nativeElement.querySelectorAll<HTMLElement>(`[${MARK_ID_ATTRIBUTE}]`);
    for (const mark of marks) {
      if (mark.getAttribute(MARK_ID_ATTRIBUTE) === id) {
        this.scrollToRect(mark.getBoundingClientRect());
        return true;
      }
    }
    return false;
  }

  /** The text leaf at a block and a place in it (what the template draws). */
  protected leafOf(blockIndex: number, path: string): ReaderLeaf {
    return this.leaves().get(readerLeafKey(blockIndex, path)) ?? EMPTY_LEAF;
  }

  /** The notes of a block, or `null` when it has none. */
  protected notesAt(blockIndex: number): readonly ReaderMarginNote[] | null {
    return this.notesByBlock().get(blockIndex) ?? null;
  }

  protected onScroll(): void {
    if (this.frame) {
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const element = this.host.nativeElement;
      const room = element.scrollHeight - element.clientHeight;
      const share = room <= 0 ? 1 : Math.min(1, Math.max(0, element.scrollTop / room));
      this.progress.set(share);
      this.progressed.emit(share);
      this.followSelection();
    });
  }

  protected onPointerDown(): void {
    // Held until a pointerup / pointercancel or a window blur (a pointer lost to another window).
    this.pointerDown = true;
  }

  protected onClick(event: MouseEvent): void {
    const target = event.target;
    const mark =
      target instanceof Element ? target.closest<HTMLElement>(`[${MARK_ID_ATTRIBUTE}]`) : null;
    if (mark?.closest('a')) {
      // A click on a highlight inside a link opens the highlight, not the link.
      event.preventDefault();
    }
    const id = mark?.getAttribute(MARK_ID_ATTRIBUTE);
    if (!mark || !id || this.doc.getSelection()?.isCollapsed === false) {
      return;
    }
    this.markActivated.emit({ id, rect: this.rectOf(mark.getBoundingClientRect()) });
  }

  protected onImageError(src: string): void {
    this.imageFailed.set(src);
  }

  /** Scrolls the host so a box (viewport coordinates) sits a fifth down from the top. */
  private scrollToRect(rect: DOMRect): void {
    const element = this.host.nativeElement;
    const top = Math.max(
      0,
      element.scrollTop + rect.top - element.getBoundingClientRect().top - element.clientHeight / 5,
    );
    const behavior = this.motion.reduced() ? 'auto' : 'smooth';
    if (typeof element.scrollTo === 'function') {
      element.scrollTo({ top, behavior });
    } else {
      element.scrollTop = top;
    }
  }

  private scrollTo(element: HTMLElement): void {
    if (typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({
        block: 'center',
        behavior: this.motion.reduced() ? 'auto' : 'smooth',
      });
    }
  }

  private scheduleSelectionCheck(): void {
    clearTimeout(this.selectionTimer);
    this.selectionTimer = setTimeout(() => this.checkSelection(), SELECTION_DEBOUNCE_MS);
  }

  private checkSelection(): void {
    const selection = this.doc.getSelection();
    const article = this.host.nativeElement.querySelector<HTMLElement>('.ui-reader__article');
    const range =
      selection && selection.rangeCount > 0 && !selection.isCollapsed
        ? selection.getRangeAt(0)
        : null;
    if (!article || !range || !article.contains(range.commonAncestorContainer)) {
      this.clearSelection();
      return;
    }
    if (this.pointerDown) {
      return;
    }
    const { text } = this.viewText();
    const offsets = rangeToOffsets(range, article, text);
    if (!offsets) {
      this.clearSelection();
      return;
    }
    if (this.active?.start === offsets.start && this.active.end === offsets.end) {
      return;
    }
    const picked = text.slice(offsets.start, offsets.end);
    const rect = this.rectOf(this.rangeRect(range));
    this.active = { ...offsets, text: picked, rect, hidden: false };
    this.selected.emit({ start: offsets.start, end: offsets.end, text: picked, rect });
  }

  /**
   * The page scrolled under the selection: report its new box so the toolbar follows, only when
   * the box changed, and report it gone while it is scrolled out of the reader's visible area.
   */
  private followSelection(): void {
    const active = this.active;
    if (!active) {
      return;
    }
    const range = this.liveRange();
    if (!range) {
      // No live selection: selectionchange reports it gone; nothing to follow meanwhile.
      return;
    }
    const rect = this.rectOf(this.rangeRect(range));
    const box = this.host.nativeElement.getBoundingClientRect();
    const outside =
      rect.top + rect.height < box.top ||
      rect.top > box.bottom ||
      rect.left + rect.width < box.left ||
      rect.left > box.right;
    if (outside) {
      if (!active.hidden) {
        active.hidden = true;
        this.selectionCleared.emit();
      }
      return;
    }
    const moved =
      rect.top !== active.rect.top ||
      rect.left !== active.rect.left ||
      rect.width !== active.rect.width ||
      rect.height !== active.rect.height;
    if (!moved && !active.hidden) {
      return;
    }
    active.rect = rect;
    active.hidden = false;
    this.selected.emit({ start: active.start, end: active.end, text: active.text, rect });
  }

  /** A clone of the live selection when it is still inside the article, else `null`. */
  private liveRange(): Range | null {
    const selection = this.doc.getSelection();
    const article = this.host.nativeElement.querySelector<HTMLElement>('.ui-reader__article');
    if (!article || !selection || selection.rangeCount === 0 || selection.isCollapsed) {
      return null;
    }
    const range = selection.getRangeAt(0);
    return article.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
  }

  private clearSelection(): void {
    const active = this.active;
    if (active) {
      this.active = null;
      // Already reported gone while scrolled out of view: no second event.
      if (!active.hidden) {
        this.selectionCleared.emit();
      }
    }
  }

  private rangeRect(range: Range): DOMRect {
    return typeof range.getBoundingClientRect === 'function'
      ? range.getBoundingClientRect()
      : new DOMRect();
  }

  private rectOf(rect: DOMRect): ReaderSelectionRect {
    return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
  }
}
