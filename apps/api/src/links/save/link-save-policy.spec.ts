import { LINK_SAVE_SOURCE } from '@shelfmark/contracts';
import type { RuleMatcher } from '../../rules/models/rule-matcher.type';
import { linkSavePolicy, narrowPolicy, policyMatcher } from './link-save-policy';
import { LINK_SAVE_FOLDER } from './models/link-save-folder.const';
import { LINK_SAVE_RULES } from './models/link-save-rules.const';

describe('linkSavePolicy', () => {
  it.each([
    [LINK_SAVE_SOURCE.Web, LINK_SAVE_RULES.All, true, LINK_SAVE_FOLDER.Request],
    [LINK_SAVE_SOURCE.Extension, LINK_SAVE_RULES.All, true, LINK_SAVE_FOLDER.Request],
    [LINK_SAVE_SOURCE.Mcp, LINK_SAVE_RULES.All, true, LINK_SAVE_FOLDER.Request],
    [LINK_SAVE_SOURCE.Import, LINK_SAVE_RULES.TagsOnly, false, LINK_SAVE_FOLDER.Request],
    [LINK_SAVE_SOURCE.Shared, LINK_SAVE_RULES.TagsOnly, true, LINK_SAVE_FOLDER.Unsorted],
  ])('%s: rules %s, ai %s, folder %s', (source, rules, ai, folder) => {
    expect(linkSavePolicy(source)).toEqual({ rules, ai, folder });
  });

  it('lets applyRules false narrow the policy and nothing widen it', () => {
    const imported = linkSavePolicy(LINK_SAVE_SOURCE.Import);
    expect(narrowPolicy(imported, { applyRules: false }).rules).toBe(LINK_SAVE_RULES.Off);
    expect(narrowPolicy(imported, { applyRules: true })).toEqual(imported);
    expect(narrowPolicy(imported, {})).toEqual(imported);
  });

  describe('policyMatcher', () => {
    const effect = { folderId: 'f1', tags: ['a'] };
    const match: RuleMatcher = (url) => (url === 'hit' ? effect : null);
    const policy = linkSavePolicy(LINK_SAVE_SOURCE.Web);

    it('passes everything on for all, drops the folder for tags-only, finds nothing for off', () => {
      expect(policyMatcher(match, policy)('hit')).toBe(effect);
      const tagsOnly = policyMatcher(match, { ...policy, rules: LINK_SAVE_RULES.TagsOnly });
      expect(tagsOnly('hit')).toEqual({ folderId: null, tags: ['a'] });
      expect(tagsOnly('miss')).toBeNull();
      expect(policyMatcher(match, { ...policy, rules: LINK_SAVE_RULES.Off })('hit')).toBeNull();
    });
  });
});
