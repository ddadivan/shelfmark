import { AI_FEATURE_MODE, AI_SUMMARY_LANGUAGE_APP, type AiSettings } from '@shelfmark/contracts';

/**
 * What Settings › AI shows until the account's settings are known: AI off, so nothing AI appears
 * before the account has answered (the API answers on for an account that never turned it off,
 * ADR 0063 section 7), the API's defaults for the rest.
 */
export const AI_SETTINGS_DEFAULT: Readonly<AiSettings> = {
  enabled: false,
  folderMode: AI_FEATURE_MODE.Suggest,
  tagsMode: AI_FEATURE_MODE.Suggest,
  summaries: true,
  includeNotes: false,
  summaryLanguage: AI_SUMMARY_LANGUAGE_APP,
  meaningSearch: true,
  ask: true,
  askHistory: true,
};
