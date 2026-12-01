import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import { compileScss } from '../../../testing/scss';
import { ReducedMotion } from '../../services/motion';
import { READER_VIEW_BLOCK } from './models/reader-block-kind.const';
import type { ReaderMarginNote } from './models/reader-margin-note.interface';
import type { ReaderMarkActivation } from './models/reader-mark-activation.interface';
import type { ReaderMark } from './models/reader-mark.interface';
import type { ReaderSelection } from './models/reader-selection.interface';
import type { ReaderViewBlock } from './models/reader-view-block.interface';
import type { ReaderViewSpan } from './models/reader-view-span.interface';
import { ReaderComponent } from './reader.component';
import { MARK_ID_ATTRIBUTE } from './models/mark-id-attribute.const';
import { rangeToOffsets } from './reader-selection';
import { readerViewText } from './reader-text';

const span = (text: string, extra: Partial<ReaderViewSpan> = {}): ReaderViewSpan => ({
  text,
  href: null,
  code: false,
  emphasis: false,
  strong: false,
  ...extra,
});

// Text: "Title\nHello brave world\none\nnested\ntwo\nx = 1\nh1\nh2\nc1"
const BLOCKS: readonly ReaderViewBlock[] = [
  { kind: READER_VIEW_BLOCK.Heading, text: 'Title', level: 2 },
  {
    kind: READER_VIEW_BLOCK.Paragraph,
    text: 'Hello brave world',
    spans: [
      span('Hello '),
      span('brave', { strong: true }),
      span(' world', { href: 'https://example.com/' }),
    ],
  },
  {
    kind: READER_VIEW_BLOCK.List,
    text: '',
    items: [
      { spans: [span('one')], items: [{ spans: [span('nested')], items: [] }] },
      { spans: [span('two')], items: [] },
    ],
  },
  { kind: READER_VIEW_BLOCK.Code, text: 'x = 1' },
  {
    kind: READER_VIEW_BLOCK.Table,
    text: '',
    header: true,
    rows: [
      ['h1', 'h2'],
      ['c1', ''],
    ],
  },
];
const TEXT = readerViewText(BLOCKS).text;
const at = (needle: string): number => TEXT.indexOf(needle);

@Component({
  imports: [ReaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-reader
      heading="An article"
      newTabLabel="opens in a new tab"
      noteLabel="Note"
      tableLabel="Table"
      [blocks]="blocks"
      [marks]="marks()"
      [notes]="notes()"
      (selected)="selections.push($event)"
      (selectionCleared)="cleared = cleared + 1"
      (markActivated)="activations.push($event)"
    />
  `,
})
class HostComponent {
  blocks = BLOCKS;
  readonly marks = signal<readonly ReaderMark[]>([]);
  readonly notes = signal<readonly ReaderMarginNote[]>([]);
  readonly selections: ReaderSelection[] = [];
  readonly activations: ReaderMarkActivation[] = [];
  cleared = 0;
  readonly reader = viewChild.required(ReaderComponent);
}

describe('ui-reader highlights', () => {
  function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    return { fixture, el, host: fixture.componentInstance };
  }
  const marksIn = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('mark')];

  /** Selects from (node, offset) to (node, offset) and lets the reader notice. */
  function select(start: [Node, number], end: [Node, number], fire = true): void {
    const range = document.createRange();
    range.setStart(...start);
    range.setEnd(...end);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    if (fire) {
      document.dispatchEvent(new Event('selectionchange'));
    }
  }
  const textNode = (el: HTMLElement, text: string): Text => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent === text) {
        return node as Text;
      }
    }
    throw new Error(`no text node "${text}"`);
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    window.getSelection()?.removeAllRanges();
  });

  describe('marks', () => {
    it('draws a mark over a range inside one leaf, text unchanged', () => {
      const { fixture, el, host } = setup();
      host.marks.set([{ id: 'a', start: at('brave'), end: at('brave') + 5 }]);
      fixture.detectChanges();
      expect(marksIn(el).map((m) => m.textContent)).toEqual(['brave']);
      expect(marksIn(el)[0].getAttribute(MARK_ID_ATTRIBUTE)).toBe('a');
      expect(el.querySelector('p')?.textContent).toContain('Hello brave world');
      expect(el.querySelector('strong mark')).not.toBeNull();
    });

    it('splits a mark across blocks and styles note and active marks', () => {
      const { fixture, el, host } = setup();
      host.marks.set([
        { id: 'a', start: at('Title'), end: at('Hello') + 5, note: true, active: true },
      ]);
      fixture.detectChanges();
      expect(marksIn(el).map((m) => m.textContent)).toEqual(['Title', 'Hello']);
      expect(marksIn(el)[0].classList).toContain('ui-reader-spans__mark--note');
      expect(marksIn(el)[0].classList).toContain('ui-reader-spans__mark--active');
    });

    it('marks inside a link, a list item, a table cell and a code block', () => {
      const { fixture, el, host } = setup();
      host.marks.set([
        { id: 'l', start: at('world'), end: at('world') + 5 },
        { id: 'i', start: at('nested'), end: at('nested') + 6 },
        { id: 'c', start: at('c1'), end: at('c1') + 2 },
        { id: 'k', start: at('x = 1'), end: at('x = 1') + 1 },
      ]);
      fixture.detectChanges();
      expect(el.querySelector('a mark')?.textContent).toBe('world');
      expect(el.querySelector('li li mark')?.textContent).toBe('nested');
      expect(el.querySelector('td mark')?.textContent).toBe('c1');
      expect(el.querySelector('pre mark')?.textContent).toBe('x');
    });

    it('draws no mark for an invalid range and never turns text into elements', () => {
      const { fixture, el, host } = setup();
      host.marks.set([{ id: 'x', start: 5, end: 5 }]);
      fixture.detectChanges();
      expect(marksIn(el)).toHaveLength(0);
    });

    it('emits markActivated with the id when a mark is clicked', () => {
      const { fixture, el, host } = setup();
      host.marks.set([{ id: 'a', start: at('brave'), end: at('brave') + 5 }]);
      fixture.detectChanges();
      marksIn(el)[0].click();
      expect(host.activations.map((a) => a.id)).toEqual(['a']);
    });

    it('does not emit markActivated while text is selected', () => {
      const { fixture, el, host } = setup();
      host.marks.set([{ id: 'a', start: at('brave'), end: at('brave') + 5 }]);
      fixture.detectChanges();
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 3], false);
      marksIn(el)[0].click();
      expect(host.activations).toHaveLength(0);
    });

    it('has no axe violations with marks and notes', async () => {
      const { fixture, el, host } = setup();
      vi.useRealTimers();
      host.marks.set([{ id: 'a', start: at('brave'), end: at('brave') + 5, note: true }]);
      host.notes.set([{ id: 'a', blockIndex: 1, text: 'My note' }]);
      fixture.detectChanges();
      expect(await axeViolations(el)).toEqual([]);
    });
  });

  describe('mark styles', () => {
    const marks = compileScss('lib/components/reader/reader-spans/reader-spans.component.scss');
    const reader = compileScss('lib/components/reader/reader.component.scss');
    /** The declarations of the first rule whose selector is exactly `selector`. */
    const rule = (css: string, selector: string): string => {
      const open = css.indexOf(`${selector} {`);
      return open < 0 ? '' : css.slice(open, css.indexOf('}', open));
    };

    it('underlines every mark solid 1px in the line colour, with a rem offset', () => {
      const body = rule(marks, '.ui-reader-spans__mark');
      expect(body).toContain(
        'text-decoration: underline solid 1px var(--ui-reader-mark-line, var(--ai))',
      );
      expect(body).toContain('text-underline-offset: 0.25rem');
    });

    it('draws a mark with a note dotted and 2px thick', () => {
      const body = rule(marks, '.ui-reader-spans__mark--note');
      expect(body).toContain('text-decoration-style: dotted');
      expect(body).toContain('text-decoration-thickness: 2px');
    });

    it('draws the active mark with the same underline 2px thick, with no border', () => {
      const body = rule(marks, '.ui-reader-spans__mark--active');
      expect(body).toContain('text-decoration-thickness: 2px');
      expect(body).not.toContain('border');
    });

    it.each(['sepia', 'black'])(
      'gives the %s theme its own fill, text and line tokens',
      (theme) => {
        const body = rule(reader, `:host([data-reader-theme=${theme}])`);
        expect(body).toContain(`--highlight-bg: var(--reader-${theme}-highlight-bg)`);
        expect(body).toContain('--highlight-text: var(--text)');
        expect(body).toContain(`--ui-reader-mark-line: var(--reader-${theme}-highlight-line)`);
      },
    );
  });

  describe('notes', () => {
    it('draws a note after its block with a visually hidden name', () => {
      const { fixture, el, host } = setup();
      host.notes.set([
        { id: 'a', blockIndex: 1, text: 'This is what happened.' },
        { id: 'b', blockIndex: 1, text: 'And another.', active: true },
        { id: 'skip', blockIndex: 0, text: '' },
      ]);
      fixture.detectChanges();
      const boxes = el.querySelectorAll('.ui-reader__noted');
      expect(boxes).toHaveLength(1);
      expect(boxes[0].querySelector('p.ui-reader__paragraph')).not.toBeNull();
      expect(
        [...boxes[0].querySelectorAll('.ui-reader__margin-note-text')].map((n) => n.textContent),
      ).toEqual(['This is what happened.', 'And another.']);
      expect(boxes[0].querySelector('.ui-reader__margin-note-label')?.textContent).toBe('Note');
      expect(boxes[0].querySelectorAll('.ui-reader__margin-note--active')).toHaveLength(1);
    });
  });

  describe('selection', () => {
    it('reports offsets, the trimmed text and a rect once the debounce passed', () => {
      const { el, host } = setup();
      const hello = textNode(el, 'Hello ');
      select([hello, 0], [textNode(el, 'brave'), 5]);
      expect(host.selections).toHaveLength(0);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(1);
      const [selection] = host.selections;
      expect(selection.start).toBe(at('Hello'));
      expect(selection.end).toBe(at('brave') + 5);
      expect(selection.text).toBe('Hello brave');
      expect(selection.rect).toEqual({ top: 0, left: 0, width: 0, height: 0 });
    });

    it('trims whitespace at both ends of the selection', () => {
      const { el, host } = setup();
      select([textNode(el, 'Hello '), 5], [textNode(el, ' world'), 1]);
      vi.advanceTimersByTime(130);
      expect(host.selections[0].text).toBe('brave');
    });

    it('reports a selection across blocks with the newline between them', () => {
      const { el, host } = setup();
      select([textNode(el, 'Title'), 2], [textNode(el, 'Hello '), 3]);
      vi.advanceTimersByTime(130);
      expect(host.selections[0].text).toBe('tle\nHel');
    });

    it('waits for the pointer to go up before reporting', () => {
      const { el, host } = setup();
      el.querySelector('ui-reader')?.dispatchEvent(new Event('pointerdown'));
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(0);
      document.dispatchEvent(new Event('pointerup'));
      vi.advanceTimersByTime(130);
      expect(host.selections.map((s) => s.text)).toEqual(['Hello']);
    });

    it('reports the same selection once and emits selectionCleared when it goes', () => {
      const { el, host } = setup();
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      document.dispatchEvent(new Event('selectionchange'));
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(1);
      window.getSelection()?.removeAllRanges();
      document.dispatchEvent(new Event('selectionchange'));
      vi.advanceTimersByTime(130);
      expect(host.cleared).toBe(1);
      document.dispatchEvent(new Event('selectionchange'));
      vi.advanceTimersByTime(130);
      expect(host.cleared).toBe(1);
    });

    it('ignores a selection outside the article', () => {
      const { el, host } = setup();
      const outside = document.createElement('p');
      outside.textContent = 'elsewhere';
      document.body.append(outside);
      select([outside.firstChild as Text, 0], [outside.firstChild as Text, 5]);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(0);
      expect(el).toBeTruthy();
      outside.remove();
    });

    it('does not count the hidden "opens in a new tab" hint as text', () => {
      const { el } = setup();
      const article = el.querySelector<HTMLElement>('.ui-reader__article') as HTMLElement;
      const link = el.querySelector('a') as HTMLElement;
      expect(link.querySelector('[data-seg-skip]')?.textContent).toContain('opens in a new tab');
      const range = document.createRange();
      range.setStart(textNode(el, 'Hello '), 0);
      range.setEnd(link, link.childNodes.length);
      const offsets = rangeToOffsets(range, article, TEXT);
      expect(offsets).toEqual({
        start: at('Hello'),
        end: at('Hello') + 'Hello brave world'.length,
      });
    });

    it('snaps boundaries between blocks to the nearest text', () => {
      const { el } = setup();
      const article = el.querySelector<HTMLElement>('.ui-reader__article') as HTMLElement;
      const range = document.createRange();
      range.setStart(article, 0);
      range.setEnd(article, article.childNodes.length);
      const offsets = rangeToOffsets(range, article, TEXT);
      expect(offsets?.start).toBe(0);
      expect(offsets?.end).toBe(TEXT.length);
    });

    it('reports nothing for a range without article text', () => {
      const { el } = setup();
      const article = el.querySelector<HTMLElement>('.ui-reader__article') as HTMLElement;
      const range = document.createRange();
      range.setStart(el.querySelector('.ui-reader__title') as Node, 0);
      range.setEnd(el.querySelector('.ui-reader__title') as Node, 1);
      expect(rangeToOffsets(range, article, TEXT)).toBeNull();
    });

    it('stops listening when destroyed', () => {
      const { fixture, el, host } = setup();
      fixture.destroy();
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(0);
    });
  });

  describe('selection details', () => {
    const rectOf = (top: number, height = 20) =>
      ({ top, left: 10, width: 100, height, bottom: top + height, right: 110 }) as DOMRect;
    let rect = rectOf(100);

    beforeEach(() => {
      rect = rectOf(100);
      Range.prototype.getBoundingClientRect = () => rect;
    });
    afterEach(() => {
      // @ts-expect-error restore jsdom, which has no Range.getBoundingClientRect
      delete Range.prototype.getBoundingClientRect;
    });

    function scrolled(el: HTMLElement): void {
      el.querySelector('ui-reader')?.dispatchEvent(new Event('scroll'));
      vi.advanceTimersByTime(40);
    }
    function hostBox(el: HTMLElement): void {
      (el.querySelector('ui-reader') as HTMLElement).getBoundingClientRect = () => rectOf(0, 600);
    }

    it('selects inside a list item and a nested one', () => {
      const { el, host } = setup();
      select([textNode(el, 'one'), 1], [textNode(el, 'nested'), 3]);
      vi.advanceTimersByTime(130);
      expect(host.selections[0].text).toBe('ne\nnes');
      select([textNode(el, 'two'), 0], [textNode(el, 'two'), 3]);
      vi.advanceTimersByTime(130);
      expect(host.selections[1].text).toBe('two');
    });

    it('selects inside a table cell and across cells', () => {
      const { el, host } = setup();
      select([textNode(el, 'c1'), 0], [textNode(el, 'c1'), 2]);
      vi.advanceTimersByTime(130);
      expect(host.selections[0].text).toBe('c1');
      select([textNode(el, 'h1'), 1], [textNode(el, 'h2'), 1]);
      vi.advanceTimersByTime(130);
      expect(host.selections[1].text).toBe('1\nh');
    });

    it('re-emits on scroll only when the box changed', () => {
      const { el, host } = setup();
      hostBox(el);
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      scrolled(el);
      expect(host.selections).toHaveLength(1);
      rect = rectOf(60);
      scrolled(el);
      expect(host.selections).toHaveLength(2);
      expect(host.selections[1].rect.top).toBe(60);
    });

    it('reports the selection gone while scrolled out of view, and back when it returns', () => {
      const { el, host } = setup();
      hostBox(el);
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      rect = rectOf(-300);
      scrolled(el);
      expect(host.cleared).toBe(1);
      expect(host.selections).toHaveLength(1);
      rect = rectOf(-400);
      scrolled(el);
      expect(host.cleared).toBe(1);
      rect = rectOf(200);
      scrolled(el);
      expect(host.selections).toHaveLength(2);
      expect(host.selections[1].rect.top).toBe(200);
    });

    it('reads the live selection on scroll and keeps no range of its own', () => {
      const { el, host } = setup();
      hostBox(el);
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5], false);
      rect = rectOf(70);
      scrolled(el);
      expect(host.selections[1].rect.top).toBe(70);
      // No live selection is left: nothing is followed, nothing is emitted.
      window.getSelection()?.removeAllRanges();
      scrolled(el);
      expect(host.selections).toHaveLength(2);
      expect(host.cleared).toBe(0);
    });

    it('reports the selection gone when the marks are redrawn', () => {
      const { fixture, el, host } = setup();
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      window.getSelection()?.removeAllRanges();
      host.marks.set([{ id: 'a', start: at('brave'), end: at('brave') + 5 }]);
      fixture.detectChanges();
      expect(host.cleared).toBe(1);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(1);
    });

    it('re-reports a selection that is still live after the marks are redrawn', () => {
      const { fixture, el, host } = setup();
      select([textNode(el, 'two'), 0], [textNode(el, 'two'), 3]);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(1);
      // The mark is in another block: the selected text node survives the redraw.
      host.marks.set([{ id: 'a', start: at('Hello'), end: at('Hello') + 5 }]);
      fixture.detectChanges();
      expect(host.cleared).toBe(1);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(2);
      expect(host.selections[1].text).toBe('two');
    });

    it('emits selectionCleared once when a hidden selection is removed', () => {
      const { el, host } = setup();
      hostBox(el);
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      rect = rectOf(-400);
      scrolled(el);
      expect(host.cleared).toBe(1);
      window.getSelection()?.removeAllRanges();
      document.dispatchEvent(new Event('selectionchange'));
      vi.advanceTimersByTime(130);
      expect(host.cleared).toBe(1);
    });

    it('does not open the link when a mark inside it is clicked', () => {
      const { fixture, el, host } = setup();
      host.marks.set([{ id: 'l', start: at('world'), end: at('world') + 5 }]);
      fixture.detectChanges();
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      el.querySelector<HTMLElement>('a mark')?.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(host.activations.map((a) => a.id)).toEqual(['l']);
      const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
      el.querySelector<HTMLElement>('a')?.dispatchEvent(plain);
      expect(plain.defaultPrevented).toBe(false);
    });

    it('does not keep a stale pointer-down: window blur releases it', () => {
      const { el, host } = setup();
      el.querySelector('ui-reader')?.dispatchEvent(new Event('pointerdown'));
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(0);
      window.dispatchEvent(new Event('blur'));
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(1);
    });

    it('keeps holding a pointer that is down for longer than 5 s (a long drag)', () => {
      const { el, host } = setup();
      el.querySelector('ui-reader')?.dispatchEvent(new Event('pointerdown'));
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(10000);
      expect(host.selections).toHaveLength(0);
      document.dispatchEvent(new Event('pointerup'));
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(1);
    });

    it('a second pointerdown without a pointerup is released by one pointerup', () => {
      const { el, host } = setup();
      const reader = el.querySelector('ui-reader');
      reader?.dispatchEvent(new Event('pointerdown'));
      reader?.dispatchEvent(new Event('pointerdown'));
      select([textNode(el, 'Hello '), 0], [textNode(el, 'Hello '), 5]);
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(0);
      document.dispatchEvent(new Event('pointerup'));
      vi.advanceTimersByTime(130);
      expect(host.selections).toHaveLength(1);
    });
  });

  describe('flash and scroll', () => {
    function stubScroll(root: HTMLElement) {
      const reader = root.querySelector('ui-reader') as HTMLElement;
      const scrollTo = vi.fn();
      reader.scrollTo = scrollTo;
      Object.defineProperty(reader, 'clientHeight', { value: 500, configurable: true });
      reader.getBoundingClientRect = () => new DOMRect(0, 10, 600, 500);
      root.querySelectorAll<HTMLElement>('[data-block]').forEach((block) => {
        block.getBoundingClientRect = () => new DOMRect(0, 410, 500, 80);
      });
      return scrollTo;
    }

    it('flashes a block once: class added, scrolled to, removed on animationend', () => {
      const { el, host } = setup();
      const scroll = stubScroll(el);
      expect(host.reader().flash(1)).toBe(true);
      const block = el.querySelector('[data-block="1"]') as HTMLElement;
      expect(block.classList).toContain('ui-reader__flash');
      expect(scroll).toHaveBeenCalledWith({ top: 300, behavior: 'smooth' });
      block.dispatchEvent(new Event('animationend'));
      expect(block.classList).not.toContain('ui-reader__flash');
    });

    it('cleans up by itself when no animation ran (reduced motion) and scrolls instantly', () => {
      const { el, host } = setup();
      TestBed.inject(ReducedMotion).setAppReduced(true);
      const scroll = stubScroll(el);
      host.reader().flash(0);
      expect(scroll).toHaveBeenCalledWith({ top: 300, behavior: 'auto' });
      const block = el.querySelector('[data-block="0"]') as HTMLElement;
      expect(block.classList).toContain('ui-reader__flash--static');
      vi.advanceTimersByTime(1900);
      expect(block.classList).toContain('ui-reader__flash--static');
      vi.advanceTimersByTime(200);
      expect(block.classList).not.toContain('ui-reader__flash');
      expect(block.classList).not.toContain('ui-reader__flash--static');
    });

    it('has no static background when motion is allowed', () => {
      const { el, host } = setup();
      stubScroll(el);
      host.reader().flash(0);
      expect(el.querySelector('[data-block="0"]')?.classList).not.toContain(
        'ui-reader__flash--static',
      );
    });

    it('answers false for a block that does not exist or a bad index', () => {
      const { host } = setup();
      expect(host.reader().flash(99)).toBe(false);
      expect(host.reader().flash(-1)).toBe(false);
      expect(host.reader().flash(1.5)).toBe(false);
    });

    it('marks every top-level block with data-block, list and table included', () => {
      const { el } = setup();
      const indexes = [...el.querySelectorAll('[data-block]')].map((e) =>
        e.getAttribute('data-block'),
      );
      expect(indexes).toEqual(['0', '1', '2', '3', '4']);
    });

    describe('scrollToOffset and scrollToMark', () => {
      // jsdom has no Range layout: define the method for the test and remove it afterwards.
      function stubRangeRect(rect: DOMRect): void {
        Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
          value: () => rect,
          configurable: true,
          writable: true,
        });
      }
      afterEach(() => {
        delete (Range.prototype as { getBoundingClientRect?: unknown }).getBoundingClientRect;
      });

      function stubLayout(root: HTMLElement, top: number) {
        const el = root.querySelector('ui-reader') as HTMLElement;
        const scrollTo = vi.fn();
        el.scrollTo = scrollTo;
        Object.defineProperty(el, 'clientHeight', { value: 500, configurable: true });
        el.scrollTop = 100;
        el.getBoundingClientRect = () => new DOMRect(0, 10, 600, 500);
        const box = new DOMRect(0, top, 50, 20);
        stubRangeRect(box);
        root.querySelectorAll<HTMLElement>('mark').forEach((m) => {
          m.getBoundingClientRect = () => new DOMRect(0, top + 1, 40, 20);
        });
        return scrollTo;
      }

      it('scrolls the host to the character box, a fifth down, smoothly', () => {
        const { el, host } = setup();
        const scrollTo = stubLayout(el, 410);
        expect(host.reader().scrollToOffset(at('brave'))).toBe(true);
        // 100 + (410 - 10) - 500 / 5
        expect(scrollTo).toHaveBeenCalledWith({ top: 400, behavior: 'smooth' });
        expect(host.reader().scrollToOffset(-5)).toBe(false);
        expect(host.reader().scrollToOffset(9999)).toBe(false);
      });

      it('is instant under reduced motion and never scrolls above the start', () => {
        const { el, host } = setup();
        TestBed.inject(ReducedMotion).setAppReduced(true);
        const scrollTo = stubLayout(el, -300);
        host.reader().scrollToOffset(at('Hello'));
        expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
      });

      it('falls back to the block when the character has no box', () => {
        const { el, host } = setup();
        const scrollTo = stubLayout(el, 0);
        stubRangeRect(new DOMRect());
        const block = el.querySelector('[data-block="1"]') as HTMLElement;
        block.getBoundingClientRect = () => new DOMRect(0, 210, 500, 80);
        host.reader().scrollToOffset(at('brave'));
        expect(scrollTo).toHaveBeenCalledWith({ top: 200, behavior: 'smooth' });
      });

      it('scrolls to a highlight by id and answers false for an unknown one', () => {
        const { fixture, el, host } = setup();
        host.marks.set([{ id: 'a', start: at('brave'), end: at('brave') + 5 }]);
        fixture.detectChanges();
        const scrollTo = stubLayout(el, 410);
        expect(host.reader().scrollToMark('a')).toBe(true);
        expect(scrollTo).toHaveBeenCalledWith({ top: 401, behavior: 'smooth' });
        expect(host.reader().scrollToMark('nope')).toBe(false);
      });

      it('sets scrollTop where scrollTo is missing', () => {
        const { el, host } = setup();
        stubLayout(el, 410);
        const reader = el.querySelector('ui-reader') as HTMLElement & { scrollTo?: unknown };
        Object.defineProperty(reader, 'scrollTo', { value: undefined, configurable: true });
        host.reader().scrollToOffset(at('brave'));
        expect(reader.scrollTop).toBe(400);
      });
    });
  });
});
