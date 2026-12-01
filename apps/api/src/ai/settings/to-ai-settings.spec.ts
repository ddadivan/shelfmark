import { AI_SETTINGS_DEFAULT } from '../models/ai-settings-default.const';
import { toStoredAiSettings } from './to-ai-settings';

const ROW = {
  enabled: true,
  folderMode: 'auto',
  tagsMode: 'off',
  summaries: false,
  includeNotes: true,
  summaryLanguage: 'fr',
  meaningSearch: false,
  ask: false,
  askHistory: false,
  enabledAt: new Date('2026-11-01T00:00:00Z'),
  introSeenAt: new Date('2026-11-01T00:00:00Z'),
  announcementSeenAt: new Date('2026-11-02T00:00:00Z'),
  backfillState: 'running',
  backfillTotal: 10,
  backfillDone: 4,
  backfillUsed: 4,
  embedFailedAt: null,
};

describe('toStoredAiSettings', () => {
  it('answers the defaults with AI on when there is no row', () => {
    expect(toStoredAiSettings(null)).toEqual({
      settings: AI_SETTINGS_DEFAULT,
      enabledAt: null,
      introSeenAt: null,
      announcementSeenAt: null,
      noticePending: true,
      backfillState: 'idle',
      backfillTotal: 0,
      backfillDone: 0,
      backfillUsed: 0,
      embedFailedAt: null,
    });
    expect(AI_SETTINGS_DEFAULT.enabled).toBe(true);
  });

  it('maps a row', () => {
    expect(toStoredAiSettings(ROW)).toEqual({
      settings: {
        enabled: true,
        folderMode: 'auto',
        tagsMode: 'off',
        summaries: false,
        includeNotes: true,
        summaryLanguage: 'fr',
        meaningSearch: false,
        ask: false,
        askHistory: false,
      },
      enabledAt: ROW.enabledAt,
      introSeenAt: ROW.introSeenAt,
      announcementSeenAt: ROW.announcementSeenAt,
      noticePending: false,
      backfillState: 'running',
      backfillTotal: 10,
      backfillDone: 4,
      backfillUsed: 4,
      embedFailedAt: null,
    });
  });

  it('holds the background work only while AI is on, never decided and the notice is unseen', () => {
    const base = { ...ROW, enabled: true, enabledAt: null, announcementSeenAt: null };
    expect(toStoredAiSettings(base).noticePending).toBe(true);
    expect(toStoredAiSettings({ ...base, announcementSeenAt: new Date() }).noticePending).toBe(
      false,
    );
    expect(toStoredAiSettings({ ...base, enabledAt: new Date() }).noticePending).toBe(false);
    expect(toStoredAiSettings({ ...base, enabled: false }).noticePending).toBe(false);
  });

  it('falls back to the defaults for values past the CHECKs', () => {
    const stored = toStoredAiSettings({
      ...ROW,
      folderMode: 'x',
      tagsMode: 'y',
      summaryLanguage: 'browser',
      backfillState: 'weird',
    });
    expect(stored.settings).toMatchObject({
      folderMode: 'suggest',
      tagsMode: 'suggest',
      summaryLanguage: 'app',
    });
    expect(stored.backfillState).toBe('idle');
  });
});
