import { AI_FEATURE_MODE, AI_TIER } from '@shelfmark/contracts';
import { AI_SETTINGS_DEFAULT } from '../models/ai-settings-default.const';
import {
  nextUtcMonthStart,
  readMockAiAccount,
  utcMonth,
  writeMockAiAccount,
} from './mock-ai-account';
import { MOCK_AI_STORAGE_KEY } from './models/mock-ai-storage-key.const';

const NOW = Date.UTC(2026, 10, 17, 12);

describe('mock AI account', () => {
  // Specs share a worker: start clean, not only end clean, so another file's leftovers can't leak in.
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('starts off for a mock account (AI pack) and on with the intro seen for the demo (Free)', () => {
    expect(readMockAiAccount(localStorage, false, NOW)).toEqual({
      settings: AI_SETTINGS_DEFAULT,
      introSeen: false,
      tier: AI_TIER.AiPack,
      month: '2026-11',
      linksUsed: 0,
      backfillUsed: 0,
      searchProcessing: false,
      askDay: '2026-11-17',
      askDayUsed: 0,
      askMonthUsed: 0,
    });
    const demo = readMockAiAccount(localStorage, true, NOW);
    expect(demo.settings.enabled).toBe(true);
    expect(demo.introSeen).toBe(true);
    expect(demo.tier).toBe(AI_TIER.Free);
  });

  it('counts Ask questions per UTC day and month', () => {
    const account = readMockAiAccount(localStorage, false, NOW);
    writeMockAiAccount(localStorage, { ...account, askDayUsed: 2, askMonthUsed: 4 });
    expect(readMockAiAccount(localStorage, false, NOW)).toMatchObject({
      askDayUsed: 2,
      askMonthUsed: 4,
    });
    const tomorrow = readMockAiAccount(localStorage, false, NOW + 86_400_000);
    expect(tomorrow).toMatchObject({ askDay: '2026-11-18', askDayUsed: 0, askMonthUsed: 4 });
    const nextMonth = readMockAiAccount(localStorage, false, Date.UTC(2026, 11, 2));
    expect(nextMonth).toMatchObject({ askDayUsed: 0, askMonthUsed: 0 });
  });

  it('keeps what was written and resets the monthly count in a new month', () => {
    const account = readMockAiAccount(localStorage, false, NOW);
    writeMockAiAccount(localStorage, {
      ...account,
      settings: { ...account.settings, enabled: true, tagsMode: AI_FEATURE_MODE.Auto },
      linksUsed: 7,
      backfillUsed: 3,
    });
    const again = readMockAiAccount(localStorage, false, NOW);
    expect(again.settings.tagsMode).toBe(AI_FEATURE_MODE.Auto);
    expect(again.linksUsed).toBe(7);
    expect(again.settings.meaningSearch).toBe(true);
    expect(again.searchProcessing).toBe(false);
    const next = readMockAiAccount(localStorage, false, Date.UTC(2026, 11, 1));
    expect(next.linksUsed).toBe(0);
    expect(next.backfillUsed).toBe(3);
  });

  it('reads broken values as the defaults', () => {
    localStorage.setItem(
      MOCK_AI_STORAGE_KEY,
      JSON.stringify({ settings: { folderMode: 'x', summaryLanguage: 'browser' }, tier: 'gold' }),
    );
    const account = readMockAiAccount(localStorage, false, NOW);
    expect(account.settings).toEqual(AI_SETTINGS_DEFAULT);
    expect(account.tier).toBe(AI_TIER.AiPack);
    localStorage.setItem(MOCK_AI_STORAGE_KEY, '{');
    expect(readMockAiAccount(localStorage, false, NOW).settings).toEqual(AI_SETTINGS_DEFAULT);
    expect(readMockAiAccount(undefined, false, NOW).introSeen).toBe(false);
  });

  it('reads the search by meaning switch and the processing toggle', () => {
    localStorage.setItem(
      MOCK_AI_STORAGE_KEY,
      JSON.stringify({ settings: { meaningSearch: false }, searchProcessing: true }),
    );
    const account = readMockAiAccount(localStorage, false, NOW);
    expect(account.settings.meaningSearch).toBe(false);
    expect(account.searchProcessing).toBe(true);
  });

  it('names the UTC month and the first day of the next one', () => {
    expect(utcMonth(NOW)).toBe('2026-11');
    expect(nextUtcMonthStart(NOW)).toBe('2026-12-01');
    expect(nextUtcMonthStart(Date.UTC(2026, 11, 31, 23))).toBe('2027-01-01');
  });
});
