import { AI_FEATURE_MODE, AI_SUMMARY_LANGUAGE_APP, type AiSettings } from '@shelfmark/contracts';

/**
 * The settings of a user without an `ai_settings` row: AI on (ADR 0063 section 7: on for every
 * account that never turned it off), the rest the defaults. Search by meaning is on for a row
 * created from AI-3 on (it only runs while AI is on). Quotas (`AI_QUOTA`) are the same on or off.
 */
export const AI_SETTINGS_DEFAULT: AiSettings = {
  enabled: true,
  folderMode: AI_FEATURE_MODE.Suggest,
  tagsMode: AI_FEATURE_MODE.Suggest,
  summaries: true,
  includeNotes: false,
  summaryLanguage: AI_SUMMARY_LANGUAGE_APP,
  meaningSearch: true,
  ask: true,
  askHistory: true,
};
