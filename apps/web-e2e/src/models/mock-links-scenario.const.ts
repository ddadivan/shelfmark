// Mirror MOCK_LINKS_SCENARIO_KEY and MOCK_LINKS_SCENARIO (apps/web links models); the e2e project
// cannot import from apps/web.
export const MOCK_LINKS_SCENARIO = {
  key: 'sm-mock-links-scenario',
  empty: 'empty',
  error: 'error',
  pendingImages: 'pending-images',
  previews: 'previews',
  showcase: 'showcase',
} as const;
