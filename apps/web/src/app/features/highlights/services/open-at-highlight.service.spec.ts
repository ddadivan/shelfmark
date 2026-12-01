import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CurrentUrl } from '../../../core/routing/current-url.service';
import { PREVIEW_MODE } from '../../link-preview/models/preview-mode.const';
import { LinkPreviewService } from '../../link-preview/services/link-preview.service';
import { PreviewReaderService } from '../../link-preview/services/preview-reader.service';
import { HighlightsStore } from '../../reader/highlights/services/highlights.store';
import { NotebookService } from '../../reader/notebook/services/notebook.service';
import { OpenAtHighlight } from './open-at-highlight.service';

function setup(url: string) {
  const current = signal(url);
  const link = signal<{ id: string } | null>({ id: 'l1' });
  const highlights = {
    linkId: signal<string | null>('l1'),
    loading: signal(false),
    placed: signal<unknown[]>([]),
    setActive: vi.fn(),
  };
  const notebook = { scrollTo: vi.fn(), show: vi.fn() };
  const reader = { setMode: vi.fn() };
  const router = { navigate: vi.fn(() => Promise.resolve(true)) };
  TestBed.configureTestingModule({
    providers: [
      OpenAtHighlight,
      { provide: CurrentUrl, useValue: { url: current } },
      { provide: Router, useValue: router },
      { provide: LinkPreviewService, useValue: { link, currentId: signal('l1') } },
      { provide: PreviewReaderService, useValue: reader },
      { provide: HighlightsStore, useValue: highlights },
      { provide: NotebookService, useValue: notebook },
    ],
  });
  TestBed.inject(OpenAtHighlight);
  return { current, highlights, notebook, reader, router };
}

const tick = () => TestBed.tick();

describe('OpenAtHighlight', () => {
  it('does nothing without ?highlight=', () => {
    const { reader, router, notebook } = setup('/links?preview=l1');
    tick();
    expect(reader.setMode).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(notebook.scrollTo).not.toHaveBeenCalled();
  });

  it('switches to Reader once and scrolls to the highlight, then drops the parameter', () => {
    const { highlights, reader, notebook, router } = setup('/links?preview=l1&highlight=h1');
    tick();
    expect(reader.setMode).toHaveBeenCalledWith(PREVIEW_MODE.Reader);
    expect(reader.setMode).toHaveBeenCalledTimes(1);
    highlights.placed.set([{ highlight: { id: 'h1' }, range: { start: 42, end: 50 } }]);
    tick();
    expect(highlights.setActive).toHaveBeenCalledWith('h1');
    expect(notebook.scrollTo).toHaveBeenCalledWith(42);
    expect(router.navigate).toHaveBeenCalledWith([], {
      queryParams: { highlight: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('opens the Notebook on a highlight that is not in the current copy', () => {
    const { highlights, notebook } = setup('/links?preview=l1&highlight=h1');
    highlights.placed.set([{ highlight: { id: 'h1' }, range: null }]);
    tick();
    expect(notebook.scrollTo).not.toHaveBeenCalled();
    expect(notebook.show).toHaveBeenCalledWith('highlights', 'panel');
  });

  it('waits while the highlights of the link load', () => {
    const { highlights, router } = setup('/links?preview=l1&highlight=h1');
    highlights.loading.set(true);
    tick();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('drops the parameter of a highlight that no longer exists, without moving', () => {
    const { highlights, notebook, router } = setup('/links?preview=l1&highlight=gone');
    highlights.placed.set([{ highlight: { id: 'h1' }, range: { start: 1, end: 2 } }]);
    tick();
    expect(highlights.setActive).not.toHaveBeenCalled();
    expect(notebook.scrollTo).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalled();
  });
});
