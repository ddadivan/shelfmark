import { TestBed } from '@angular/core/testing';
import {
  LINK_KIND,
  READER_BLOCK_KIND,
  type ReaderArticle,
  type ReaderProgressResponse,
} from '@shelfmark/contracts';
import { of, throwError, type Observable } from 'rxjs';
import { readerBlock } from '../../../../testing/reader-block';
import { createLinkPreviewStub, PREVIEW_STUB_LINK } from '../../../../testing/link-preview-stub';
import { loadEnglish, provideTranslocoForTest } from '../../../testing/transloco-testing';
import { READER_API } from '../../reader/models/reader-api.const';
import { NotebookService } from '../../reader/notebook/services/notebook.service';
import { READER_SAMPLE } from '../../reader/models/reader-sample.const';
import { PREVIEW_BODY_KIND } from '../models/preview-body-kind.const';
import { PREVIEW_MODE } from '../models/preview-mode.const';
import { LinkPreviewService } from './link-preview.service';
import { PreviewReaderService } from './preview-reader.service';

const ARTICLE: ReaderArticle = {
  version: 2,
  title: 'Angular overview',
  author: 'Angular team',
  publishedAt: '2026-10-02T10:00:00.000Z',
  minutes: 10,
  blocks: [readerBlock(READER_BLOCK_KIND.Paragraph, 'Text')],
};

async function setup(article: ReaderArticle | null | 'fail' = ARTICLE, sample = false) {
  const preview = createLinkPreviewStub();
  const api = {
    article: vi.fn(() =>
      article === 'fail' ? throwError(() => new Error('offline')) : of({ article }),
    ),
    progress: vi.fn(() => of([])),
    linkProgress: vi.fn((): Observable<ReaderProgressResponse> => of({ progress: null })),
    saveProgress: vi.fn(() => of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      PreviewReaderService,
      NotebookService,
      { provide: LinkPreviewService, useValue: preview },
      { provide: READER_API, useValue: api },
      { provide: READER_SAMPLE, useValue: sample },
    ],
  });
  await loadEnglish();
  const service = TestBed.inject(PreviewReaderService);
  const settle = () => TestBed.tick();
  const notebook = TestBed.inject(NotebookService);
  return { service, preview, api, settle, notebook };
}

describe('PreviewReaderService', () => {
  afterEach(() => localStorage.clear());

  it('starts on Site and loads nothing until Reader is chosen', async () => {
    const { service, api } = await setup();
    expect(service.mode()).toBe(PREVIEW_MODE.Site);
    expect(service.reading()).toBe(false);
    TestBed.tick();
    expect(api.article).not.toHaveBeenCalled();
  });

  it('loads the article in Reader and describes it', async () => {
    const { service, api } = await setup();
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.article()).toEqual(ARTICLE));
    expect(api.article).toHaveBeenCalledWith(PREVIEW_STUB_LINK.id);
    expect(service.empty()).toBe(false);
    expect(service.meta()).toContain('Angular team');
    expect(service.meta()).toContain('10 min read');
    expect(service.notice()).toBe('');
  });

  it('says the text is a sample while the mock API serves canned articles', async () => {
    const { service } = await setup(ARTICLE, true);
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.article()).toEqual(ARTICLE));
    expect(service.notice()).toBe('Sample text: run the API for real articles');
  });

  it('remembers the mode per site', async () => {
    const { service, preview } = await setup();
    service.setMode(PREVIEW_MODE.Reader);
    preview.host.set('example.org');
    expect(service.mode()).toBe(PREVIEW_MODE.Site);
    preview.host.set('www.angular.dev');
    expect(service.mode()).toBe(PREVIEW_MODE.Reader);
  });

  it('explains a page without text, a video, and a blocked site', async () => {
    const { service, preview } = await setup(null);
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.empty()).toBe(true));
    expect(service.notice()).toContain('This page has no article text');
    preview.link.set({ ...PREVIEW_STUB_LINK, kind: LINK_KIND.Video });
    expect(service.notice()).toContain('A video has no text to read');
  });

  it('says why Reader shows when the site refuses the frame', async () => {
    const { service, preview } = await setup();
    preview.body.set(PREVIEW_BODY_KIND.Blocked);
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.article()).not.toBeNull());
    expect(service.notice()).toContain("doesn't allow showing the page here");
  });

  it('treats a failed request as a page without text', async () => {
    const { service } = await setup('fail');
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.empty()).toBe(true));
    expect(service.article()).toBeNull();
  });

  it('keeps reading progress in steps, and retries after a failed write', async () => {
    const { service, api } = await setup();
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.article()).not.toBeNull());
    await service.onProgress(0.02);
    expect(api.saveProgress).not.toHaveBeenCalled();
    await service.onProgress(0.5);
    expect(api.saveProgress).toHaveBeenCalledWith(PREVIEW_STUB_LINK.id, {
      fraction: 0.5,
      minutesLeft: 5,
    });
    await service.onProgress(0.52);
    expect(api.saveProgress).toHaveBeenCalledTimes(1);
    api.saveProgress.mockReturnValueOnce(throwError(() => new Error('offline')));
    await service.onProgress(0.7);
    await service.onProgress(0.71);
    expect(api.saveProgress).toHaveBeenCalledTimes(3);
  });

  it('"Mark as read" stores the progress as done, and reading back up takes it back', async () => {
    const { service, api } = await setup();
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.article()).not.toBeNull());
    await vi.waitFor(() => expect(api.linkProgress).toHaveBeenCalled());
    expect(service.isFinished()).toBe(false);
    await service.markAsRead();
    expect(api.saveProgress).toHaveBeenCalledWith(PREVIEW_STUB_LINK.id, {
      fraction: 1,
      minutesLeft: 0,
    });
    expect(service.isFinished()).toBe(true);
    await service.onProgress(0.5);
    expect(service.isFinished()).toBe(false);
  });

  it('reads that the link is finished from the stored progress, so it survives a reload', async () => {
    const { service, api } = await setup();
    api.linkProgress.mockReturnValue(
      of({
        progress: { linkId: PREVIEW_STUB_LINK.id, fraction: 1, minutesLeft: 0, updatedAt: 'now' },
      }),
    );
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.isFinished()).toBe(true));
    expect(api.linkProgress).toHaveBeenCalledWith(PREVIEW_STUB_LINK.id);
  });

  it('is not finished for a link read only half way', async () => {
    const { service, api } = await setup();
    api.linkProgress.mockReturnValue(
      of({
        progress: { linkId: PREVIEW_STUB_LINK.id, fraction: 0.5, minutesLeft: 5, updatedAt: 'now' },
      }),
    );
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(api.linkProgress).toHaveBeenCalled());
    expect(service.isFinished()).toBe(false);
  });

  it('says so and stays unfinished when Mark as read fails', async () => {
    const { service, api } = await setup();
    service.setMode(PREVIEW_MODE.Reader);
    await vi.waitFor(() => expect(service.article()).not.toBeNull());
    api.saveProgress.mockReturnValueOnce(throwError(() => new Error('offline')));
    await service.markAsRead();
    expect(service.isFinished()).toBe(false);
  });

  it('toggles the details and changes the reading settings', async () => {
    const { service } = await setup();
    expect(service.detailsOpen()).toBe(false);
    service.toggleDetails();
    expect(service.detailsOpen()).toBe(true);
    service.setSettings({ font: 'serif' });
    expect(service.settings().font).toBe('serif');
  });

  it('closes the Notebook when Details open, and Details when the Notebook opens', async () => {
    const { service, notebook, settle } = await setup();
    notebook.show();
    settle();
    expect(service.detailsOpen()).toBe(false);

    service.toggleDetails();
    settle();
    expect(notebook.open()).toBe(false);
    expect(service.detailsOpen()).toBe(true);

    notebook.show();
    settle();
    expect(notebook.open()).toBe(true);
    expect(service.detailsOpen()).toBe(false);

    service.toggleDetails();
    settle();
    expect(service.detailsOpen()).toBe(true);
    service.toggleDetails();
    expect(service.detailsOpen()).toBe(false);
  });
});
