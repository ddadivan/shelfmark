import { TestBed } from '@angular/core/testing';
import type { LinkShareResponse, UpdateLinkShareRequest } from '@shelfmark/contracts';
import { DialogService, ToastService } from '@shelfmark/ui';
import { of, throwError } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { loadEnglish, provideTranslocoForTest } from '../../../../testing/transloco-testing';
import { LINK_SHARE_API } from '../models/link-share-api.const';
import type { LinkShareApi } from '../models/link-share-api.interface';
import { LINK_SHARE_OFF } from '../models/link-share-off.const';
import { ShareHighlightsActions } from './share-highlights-actions.service';

const ON: LinkShareResponse = {
  enabled: true,
  token: 'tokentokentokentokento',
  path: '/s/tokentokentokentokento',
  highlightIds: ['a'],
  showNotes: true,
  showName: false,
  showDigest: false,
  updatedAt: '2026-12-01T10:00:00.000Z',
};

async function setup(initial: LinkShareResponse, api: Partial<LinkShareApi> = {}) {
  const open = vi.fn(() => ({ result: Promise.resolve(undefined) }));
  const show = vi.fn();
  const put = vi.fn((_id: string, request: UpdateLinkShareRequest) =>
    of({ ...ON, ...request, enabled: true }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      { provide: DialogService, useValue: { open } },
      { provide: ToastService, useValue: { show } },
      { provide: LINK_SHARE_API, useValue: { get: () => of(initial), put, stop: vi.fn(), ...api } },
    ],
  });
  await loadEnglish();
  return { actions: TestBed.inject(ShareHighlightsActions), open, show, put };
}

describe('ShareHighlightsActions', () => {
  it('opens the dialog for the article', async () => {
    const { actions, open } = await setup(LINK_SHARE_OFF);
    await actions.open('link-1', 'Why links break');
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ data: { linkId: 'link-1', title: 'Why links break' } }),
    );
  });

  describe('the Digest switch', () => {
    it('opens the dialog instead of publishing when nothing is shared yet', async () => {
      const { actions, open, put } = await setup(LINK_SHARE_OFF);
      expect(await actions.setShowDigest('link-1', 'T', true)).toBe(false);
      expect(open).toHaveBeenCalledTimes(1);
      expect(put).not.toHaveBeenCalled();
    });

    it('has nothing to do when switching off without a share', async () => {
      const { actions, open, put } = await setup(LINK_SHARE_OFF);
      expect(await actions.setShowDigest('link-1', 'T', false)).toBe(false);
      expect(open).not.toHaveBeenCalled();
      expect(put).not.toHaveBeenCalled();
    });

    it('changes only showDigest of the existing share, on and off', async () => {
      const { actions, open, put } = await setup(ON);
      expect(await actions.setShowDigest('link-1', 'T', true)).toBe(true);
      expect(put).toHaveBeenLastCalledWith('link-1', {
        highlightIds: ['a'],
        showNotes: true,
        showName: false,
        showDigest: true,
      });
      expect(await actions.setShowDigest('link-1', 'T', false)).toBe(false);
      expect(open).not.toHaveBeenCalled();
    });

    it('says so when the change did not happen and answers the share as it is', async () => {
      const { actions, show } = await setup(ON, {
        put: () => throwError(() => mockHttpError(500)),
      });
      expect(await actions.setShowDigest('link-1', 'T', true)).toBe(false);
      expect(show).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Couldn’t change the shared page. Try again.' }),
      );
    });
  });
});
