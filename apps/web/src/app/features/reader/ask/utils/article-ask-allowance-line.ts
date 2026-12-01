import { AI_QUOTA, ASK_PERIOD, type AiTier, type AskAllowance } from '@shelfmark/contracts';
import { pluralKey } from '../../../../core/i18n/plural-key';
import { askAllowanceLine } from '../../../ai/utils/ask-allowance-line';

/**
 * The line under the composer: "4 of 5 questions left this month" (`articleAsk.allowance`), the
 * left count from the API and the total from the account's tier (`AI_QUOTA`). Without the tier the
 * plain "{n} questions left" line of Ask your shelf stands in.
 */
export function articleAskAllowanceLine(
  allowance: AskAllowance,
  tier: AiTier | null,
): { key: string; params: Record<string, number> } {
  if (tier === null) {
    const plain = askAllowanceLine(allowance);
    return { key: plain.key, params: { count: plain.count } };
  }
  const day = allowance.period === ASK_PERIOD.Day;
  const total = day ? AI_QUOTA[tier].questionsPerDay : AI_QUOTA[tier].questionsPerMonth;
  return {
    key: pluralKey(day ? 'articleAsk.allowance.day' : 'articleAsk.allowance.month', total),
    params: { left: allowance.questionsLeft, total },
  };
}
