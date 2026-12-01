import {
  DEMO_LIMIT,
  HIGHLIGHT_ERROR_MESSAGE,
  HIGHLIGHT_LIMIT,
  type HighlightRevisitResponse,
  type HighlightSummaryResponse,
  type LinkHighlightsResponse,
} from '@shelfmark/contracts';
import { createAuthTestApp } from '../../test-utils/auth-test-app';
import { asUser } from '../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../test-utils/models/auth-test-app.interface';
import { resetRateLimits } from '../../test-utils/reset-rate-limits';
import { signInDemo } from '../../test-utils/sign-in-demo';
import { DEMO_READER_COPIES } from './models/demo-reader-copies.const';
import { DEMO_SEED } from './demo-seed';

describe('demo seed: highlights', () => {
  let t: AuthTestApp;

  beforeAll(async () => {
    t = await createAuthTestApp();
  });

  afterEach(async () => {
    await t.db.truncateAll();
    resetRateLimits(t.app);
  });

  afterAll(async () => {
    await t.close();
  });

  it('puts highlights on two seed articles with a stored copy, anchored and readable', async () => {
    const demo = await signInDemo(t.app, t.baseUrl);
    const agent = asUser(t.app, demo);
    const total = DEMO_READER_COPIES.reduce((sum, copy) => sum + copy.highlights.length, 0);
    expect(DEMO_READER_COPIES).toHaveLength(2);

    expect((await agent.get('/api/highlights/summary').expect(200)).body).toEqual({
      highlights: total,
      articles: 2,
    } satisfies HighlightSummaryResponse);

    for (const copy of DEMO_READER_COPIES) {
      const link = await t.db.prisma.link.findFirstOrThrow({
        where: { userId: demo.userId, url: copy.url },
      });
      const body = (await agent.get(`/api/links/${link.id}/highlights`).expect(200))
        .body as LinkHighlightsResponse;
      expect(body.items.map((item) => item.text).sort()).toEqual(
        copy.highlights.map((entry) => entry.quote).sort(),
      );
      expect(body.items.every((item) => item.anchored && item.blockNumber !== null)).toBe(true);
      expect(body.items.some((item) => item.note !== null)).toBe(true);
    }
  });

  it('seeds an old highlight, so Revisit has something to show', async () => {
    const demo = await signInDemo(t.app, t.baseUrl);
    const body = (await asUser(t.app, demo).get('/api/highlights/revisit').expect(200))
      .body as HighlightRevisitResponse;
    expect(body.items.length).toBeGreaterThan(0);
    expect(body.items.length).toBeLessThanOrEqual(HIGHLIGHT_LIMIT.RevisitCount);
  });

  it('keeps every seed copy tied to a seed link and its quotes inside one paragraph', () => {
    const urls = new Set(DEMO_SEED.links.map((link) => link.url));
    for (const copy of DEMO_READER_COPIES) {
      expect(urls.has(copy.url)).toBe(true);
      for (const { quote } of copy.highlights) {
        expect(copy.paragraphs.filter((paragraph) => paragraph.includes(quote))).toHaveLength(1);
      }
    }
  });

  it('caps a demo sandbox at DEMO_LIMIT.MaxHighlights with the usual message', async () => {
    const demo = await signInDemo(t.app, t.baseUrl);
    const agent = asUser(t.app, demo);
    const copy = DEMO_READER_COPIES[0]!;
    const link = await t.db.prisma.link.findFirstOrThrow({
      where: { userId: demo.userId, url: copy.url },
    });
    const existing = await t.db.prisma.highlight.count({ where: { userId: demo.userId } });
    await t.db.prisma.$executeRaw`
      INSERT INTO highlights (id, user_id, link_id, text, start_offset, end_offset, text_hash, updated_at)
      SELECT gen_random_uuid(), ${demo.userId}::uuid, ${link.id}::uuid, 'row ' || g, 1000 + g * 10,
             1005 + g * 10, repeat('a', 64), now()
      FROM generate_series(1, ${DEMO_LIMIT.MaxHighlights - existing}::int) AS g`;
    const first = (
      (await agent.get(`/api/links/${link.id}/highlights`).expect(200))
        .body as LinkHighlightsResponse
    ).items[0]!;
    const res = await agent
      .post(`/api/links/${link.id}/highlights`)
      .send({ startOffset: first.startOffset, endOffset: first.endOffset, text: first.text })
      .expect(409);
    expect((res.body as { message: string }).message).toBe(HIGHLIGHT_ERROR_MESSAGE.PerUser);
  });
});
