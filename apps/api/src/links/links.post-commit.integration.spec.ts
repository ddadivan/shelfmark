import { Logger } from '@nestjs/common';
import type { LinkResponse } from '@shelfmark/contracts';
import { vi } from 'vitest';
import { createAuthTestApp } from '../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../test-utils/isolation/create-isolation-users';
import { asUser } from '../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../test-utils/models/isolation-users.interface';
import { resetRateLimits } from '../../test-utils/reset-rate-limits';
import { AiEmbedService } from '../ai/embeddings/ai-embed.service';
import { AiJobsService } from '../ai/jobs/ai-jobs.service';
import { SafeFetcherService } from '../fetcher/safe-fetcher.service';
import { LinkImageCaptureService } from './images/link-image-capture.service';

const SECRET_TEXT = 'secret page text';
const PAGE = `<html><head><title>Fetched</title>
<meta property="og:image" content="https://cdn.test/cover.png"></head></html>`;

describe('links API: steps after the create commit are best effort', () => {
  const fetch = vi.fn<SafeFetcherService['fetch']>();
  let t: AuthTestApp;
  let users: IsolationUsers;

  beforeAll(async () => {
    t = await createAuthTestApp({
      overrides: [{ provide: SafeFetcherService, useValue: { fetch } }],
    });
  });

  beforeEach(async () => {
    fetch.mockReset();
    fetch.mockResolvedValue({
      finalUrl: 'https://site.test/page',
      status: 200,
      contentType: 'text/html',
      body: PAGE,
    });
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  it('answers 201 with the link when image capture, AI start and the embed kick all throw', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const capture = vi
      .spyOn(t.app.get(LinkImageCaptureService), 'capture')
      .mockRejectedValue(new Error(SECRET_TEXT));
    vi.spyOn(t.app.get(AiJobsService), 'start').mockImplementation(() => {
      throw new Error(SECRET_TEXT);
    });
    vi.spyOn(t.app.get(AiEmbedService), 'kick').mockRejectedValue(new Error(SECRET_TEXT));
    const res = await asUser(t.app, users.owner)
      .post('/api/links')
      .send({ url: 'https://site.test/page' })
      .expect(201);
    const link = res.body as LinkResponse;
    expect(capture).toHaveBeenCalled();
    expect(link.title).toBe('Fetched');
    expect(JSON.stringify(res.body)).not.toContain(SECRET_TEXT);
    expect(await t.db.prisma.link.count({ where: { userId: users.owner.userId } })).toBe(1);
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain(SECRET_TEXT);
  });
});
