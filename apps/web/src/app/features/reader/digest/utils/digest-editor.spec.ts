import { DIGEST_LIMIT, type LinkDigest } from '@shelfmark/contracts';
import { cleanPoints, digestChanged, digestRequest, type DigestEdit } from './digest-editor';

const saved: LinkDigest = {
  kind: 'key-points',
  goal: '',
  points: ['A', 'B'],
  quoteIds: ['h1'],
  source: 'ai',
  updatedAt: '2026-12-01T00:00:00.000Z',
};
const edit: DigestEdit = {
  kind: 'key-points',
  goal: '',
  points: ['A', 'B'],
  quoteIds: ['h1'],
  source: 'ai',
};

describe('digest editor helpers', () => {
  it('trims points and drops blank ones', () => {
    expect(cleanPoints([' A ', '', '  ', 'B'])).toEqual(['A', 'B']);
  });

  it('is unchanged against an equal Digest, blanks ignored', () => {
    expect(digestChanged(saved, { ...edit, points: ['A', ' ', 'B'] })).toBe(false);
  });

  it('sees an edited point, a changed kind or quotes', () => {
    expect(digestChanged(saved, { ...edit, points: ['A', 'C'] })).toBe(true);
    expect(digestChanged(saved, { ...edit, kind: 'summary' })).toBe(true);
    expect(digestChanged(saved, { ...edit, quoteIds: [] })).toBe(true);
  });

  it('ignores a goal outside the goal kind, sees it inside', () => {
    expect(digestChanged(saved, { ...edit, goal: 'anything' })).toBe(false);
    const withGoal = { ...saved, kind: 'goal', goal: 'decide' } as LinkDigest;
    expect(digestChanged(withGoal, { ...edit, kind: 'goal', goal: ' decide ' })).toBe(false);
    expect(digestChanged(withGoal, { ...edit, kind: 'goal', goal: 'other' })).toBe(true);
  });

  it('with nothing stored only a real point counts', () => {
    expect(digestChanged(null, { ...edit, points: [' '] })).toBe(false);
    expect(digestChanged(null, edit)).toBe(true);
  });

  it('builds a request within the API limits', () => {
    const points = Array.from({ length: 20 }, () => 'x'.repeat(DIGEST_LIMIT.PointMax + 10));
    const request = digestRequest({ ...edit, points });
    expect(request.points).toHaveLength(DIGEST_LIMIT.PointsMax);
    expect(request.points[0]).toHaveLength(DIGEST_LIMIT.PointMax);
    expect(request.goal).toBe('');
  });
});
