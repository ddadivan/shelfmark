import { POPUP_DRAFT_KEY } from '../models/popup-draft-key.const';
import { POPUP_DRAFT_MAX_AGE_MS } from '../models/popup-draft-max-age-ms.const';
import type { PopupDraft } from '../models/popup-draft.interface';
import { clearPopupDraft, readPopupDraft, writePopupDraft } from './popup-draft';

const DRAFT: PopupDraft = {
  url: 'https://example.com/a',
  note: 'Read later',
  tags: ['news'],
  folderId: 'f1',
  newFolderName: null,
  savedAt: 1_000,
};

describe('popup draft', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('keeps and reads back the form of one page', () => {
    writePopupDraft(DRAFT);
    expect(readPopupDraft(DRAFT.url, 2_000)).toEqual(DRAFT);
    expect(readPopupDraft('https://example.com/b', 2_000)).toBeNull();
  });

  it('drops a draft older than a day', () => {
    writePopupDraft(DRAFT);
    expect(readPopupDraft(DRAFT.url, DRAFT.savedAt + POPUP_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(localStorage.getItem(POPUP_DRAFT_KEY)).toBeNull();
  });

  it('ignores a broken or foreign value and forgets on clear', () => {
    localStorage.setItem(POPUP_DRAFT_KEY, '{"url":1}');
    expect(readPopupDraft(DRAFT.url)).toBeNull();
    localStorage.setItem(POPUP_DRAFT_KEY, 'not json');
    expect(readPopupDraft(DRAFT.url)).toBeNull();
    writePopupDraft(DRAFT);
    clearPopupDraft();
    expect(readPopupDraft(DRAFT.url, 2_000)).toBeNull();
  });
});
