import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SaveSharedHighlightsResponse } from '@shelfmark/contracts';
import { ToastService } from '@shelfmark/ui';
import { of } from 'rxjs';
import { loadEnglish, provideTranslocoForTest } from '../../../testing/transloco-testing';
import { SHARED_HIGHLIGHTS_API } from '../models/shared-highlights-api.const';
import { SharedSave } from './shared-save.service';

const TOKEN = 'sampleToken-sampleToke';

async function titleOf(
  response: SaveSharedHighlightsResponse,
  name: string | null,
): Promise<string | undefined> {
  const show = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      provideRouter([]),
      { provide: ToastService, useValue: { show } },
      { provide: SHARED_HIGHLIGHTS_API, useValue: { page: vi.fn(), save: () => of(response) } },
    ],
  });
  await loadEnglish();
  const saved = await TestBed.inject(SharedSave).save(TOKEN, name);
  expect(saved).toEqual({ ...response, token: TOKEN });
  return (show.mock.calls[0]?.[0] as { title: string } | undefined)?.title;
}

describe('SharedSave', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([
    [{ linkId: 'l', created: true, added: 2 }, 'Sam', 'Saved to Unsorted with Sam’s 2 highlights'],
    [{ linkId: 'l', created: true, added: 1 }, 'Sam', 'Saved to Unsorted with Sam’s 1 highlight'],
    [{ linkId: 'l', created: true, added: 2 }, null, 'Saved to Unsorted with 2 highlights'],
    [
      { linkId: 'l', created: false, added: 2 },
      'Sam',
      'Added Sam’s 2 highlights to your saved copy',
    ],
    [{ linkId: 'l', created: false, added: 1 }, null, 'Added 1 highlight to your saved copy'],
    [{ linkId: 'l', created: true, added: 0 }, 'Sam', 'Saved to Unsorted'],
    [{ linkId: 'l', created: false, added: 0 }, 'Sam', 'You already have this article'],
  ] as const)('words %j from %s as "%s"', async (response, name, expected) => {
    expect(await titleOf(response, name)).toBe(expected);
  });
});
