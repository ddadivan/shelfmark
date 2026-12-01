import { LINK_SAVE_SOURCE, type LinkSaveSource } from '@shelfmark/contracts';
import type { RuleMatcher } from '../../rules/models/rule-matcher.type';
import { LINK_SAVE_FOLDER } from './models/link-save-folder.const';
import { LINK_SAVE_RULES } from './models/link-save-rules.const';
import type { LinkSavePolicy } from './models/link-save-policy.interface';

/**
 * What a save may do on its own, by where it came from (auto-tag pipeline, ADR 0063 section 7):
 * - web, extension, mcp: all rules, AI per the user's settings;
 * - import: only the tags of a rule (the file decides the folder), never an AI job (ADR 0056);
 * - shared (Save to my shelf): always Unsorted, only rule tags, AI on.
 */
export function linkSavePolicy(source: LinkSaveSource): LinkSavePolicy {
  switch (source) {
    case LINK_SAVE_SOURCE.Web:
    case LINK_SAVE_SOURCE.Extension:
    case LINK_SAVE_SOURCE.Mcp:
      return { rules: LINK_SAVE_RULES.All, ai: true, folder: LINK_SAVE_FOLDER.Request };
    case LINK_SAVE_SOURCE.Import:
      return { rules: LINK_SAVE_RULES.TagsOnly, ai: false, folder: LINK_SAVE_FOLDER.Request };
    case LINK_SAVE_SOURCE.Shared:
      return { rules: LINK_SAVE_RULES.TagsOnly, ai: true, folder: LINK_SAVE_FOLDER.Unsorted };
  }
}

/**
 * The request flag `applyRules: false` (web) can only narrow the policy: it turns the rules off,
 * it never turns them on.
 */
export function narrowPolicy(
  policy: LinkSavePolicy,
  request: { applyRules?: boolean },
): LinkSavePolicy {
  return request.applyRules === false ? { ...policy, rules: LINK_SAVE_RULES.Off } : policy;
}

/**
 * The rule matcher as the policy lets it act: `off` finds nothing, `tags-only` drops the rule's
 * folder and keeps its tags.
 */
export function policyMatcher(match: RuleMatcher, policy: LinkSavePolicy): RuleMatcher {
  if (policy.rules === LINK_SAVE_RULES.Off) return () => null;
  if (policy.rules === LINK_SAVE_RULES.All) return match;
  return (url) => {
    const rule = match(url);
    return rule === null ? null : { ...rule, folderId: null };
  };
}
