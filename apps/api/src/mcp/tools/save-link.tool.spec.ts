import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { type CreateLinkRequest, MCP_ERROR_MESSAGE } from '@shelfmark/contracts';
import type { CreateLinkResult } from '../../links/models/create-link-result.interface';
import { MCP_TOOL_CALL_KIND } from '../models/mcp-tool-call-kind.const';
import { SaveLinkTool } from './save-link.tool';

const PRINCIPAL = {
  userId: 'u1',
  tokenId: 't1',
  tokenName: 'Token',
  includeNotes: false,
  access: 'save' as const,
};
const ROW = {
  id: 'l1',
  url: 'https://example.test/a',
  title: 'A',
  folderId: null,
  note: null,
  summary: null,
  summarySource: null,
  kind: 'other',
  isFavorite: false,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  lastOpenedAt: null,
  tags: [],
};

/** The release of a reserved save when the create does not add a link (the integration spec covers the rest). */
describe('SaveLinkTool budget', () => {
  const build = (create: () => Promise<CreateLinkResult>) => {
    const prisma = {
      link: {
        findFirst: vi
          .fn()
          // recent duplicate: none; trashed key: none; the saved row for the answer.
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValue(ROW),
      },
      folder: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const creator = {
      create: vi.fn((_userId: string, _request: CreateLinkRequest) => create()),
    };
    const usage = {
      reserveSave: vi.fn().mockResolvedValue(true),
      releaseSave: vi.fn().mockResolvedValue(undefined),
    };
    const tool = new SaveLinkTool(prisma as never, creator as never, usage as never);
    return { tool, creator, usage, prisma };
  };

  /** recent: none; trashed key: none; the lookup of a committed link after a throw: none. */
  const noCommittedLink = (prisma: ReturnType<typeof build>['prisma']) => {
    prisma.link.findFirst.mockReset();
    prisma.link.findFirst.mockResolvedValue(null);
  };

  it('keeps the save for a created link', async () => {
    const { tool, usage } = build(() =>
      Promise.resolve({ link: { id: 'l1' } as never, created: true }),
    );
    const outcome = await tool.run(PRINCIPAL, { url: 'https://example.test/a' });
    expect(outcome.kind).toBe(MCP_TOOL_CALL_KIND.Ok);
    expect(usage.releaseSave).not.toHaveBeenCalled();
  });

  it('gives the save back for a replay of the key', async () => {
    const { tool, usage } = build(() =>
      Promise.resolve({ link: { id: 'l1' } as never, created: false }),
    );
    const outcome = await tool.run(PRINCIPAL, { url: 'https://example.test/a' });
    expect(outcome).toMatchObject({ kind: MCP_TOOL_CALL_KIND.Ok });
    expect(usage.releaseSave).toHaveBeenCalledWith('t1', expect.any(Date));
  });

  it('gives the save back for a 4xx refusal and answers its fixed message', async () => {
    const { tool, usage, prisma } = build(() =>
      Promise.reject(new ConflictException('Link limit reached')),
    );
    noCommittedLink(prisma);
    expect(await tool.run(PRINCIPAL, { url: 'https://example.test/a' })).toEqual({
      kind: MCP_TOOL_CALL_KIND.Error,
      message: 'Link limit reached',
    });
    expect(usage.releaseSave).toHaveBeenCalledTimes(1);
  });

  it('gives the save back and rethrows a server error without leaking it into the result', async () => {
    const { tool, usage, prisma } = build(() =>
      Promise.reject(new InternalServerErrorException('boom')),
    );
    noCommittedLink(prisma);
    await expect(tool.run(PRINCIPAL, { url: 'https://example.test/a' })).rejects.toThrow('boom');
    expect(usage.releaseSave).toHaveBeenCalledTimes(1);
  });

  it('keeps the save and answers the link when the create throws after its commit', async () => {
    const { tool, usage, prisma } = build(() => Promise.reject(new Error('after commit')));
    // recent: none; trashed key: none; committed link by key: found; the saved row for the answer.
    prisma.link.findFirst.mockReset();
    prisma.link.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'l1' })
      .mockResolvedValue(ROW);
    const outcome = await tool.run(PRINCIPAL, { url: 'https://example.test/a' });
    expect(outcome).toMatchObject({
      kind: MCP_TOOL_CALL_KIND.Ok,
      structured: { created: true },
    });
    expect(usage.releaseSave).not.toHaveBeenCalled();
  });

  it('salts the key again for every trashed link of the window', async () => {
    const { tool, creator, prisma } = build(() =>
      Promise.resolve({ link: { id: 'l1' } as never, created: true }),
    );
    prisma.link.findFirst.mockReset();
    prisma.link.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'trashed-1' })
      .mockResolvedValueOnce({ id: 'trashed-2' })
      .mockResolvedValueOnce(null)
      .mockResolvedValue(ROW);
    await tool.run(PRINCIPAL, { url: 'https://example.test/a' });
    const looked = prisma.link.findFirst.mock.calls
      .slice(1, 4)
      .map((call) => (call[0] as { where: { idempotencyKey: string } }).where.idempotencyKey);
    expect(new Set(looked).size).toBe(3);
    expect(creator.create.mock.calls[0][1].idempotencyKey).toBe(looked[2]);
  });

  it('maps an unknown 4xx text to a generic refusal', async () => {
    const { tool, prisma } = build(() =>
      Promise.reject(new BadRequestException('internal detail: column x')),
    );
    noCommittedLink(prisma);
    expect(await tool.run(PRINCIPAL, { url: 'https://example.test/a' })).toEqual({
      kind: MCP_TOOL_CALL_KIND.Error,
      message: MCP_ERROR_MESSAGE.SaveRefused,
    });
  });

  it('keeps the original refusal when giving the save back fails', async () => {
    const { tool, usage, prisma } = build(() =>
      Promise.reject(new ConflictException('Link limit reached')),
    );
    noCommittedLink(prisma);
    usage.releaseSave.mockRejectedValue(new Error('db down'));
    expect(await tool.run(PRINCIPAL, { url: 'https://example.test/a' })).toEqual({
      kind: MCP_TOOL_CALL_KIND.Error,
      message: 'Link limit reached',
    });
  });

  it('retries once with a salted key when the replayed link was trashed meanwhile', async () => {
    const { tool, creator, usage, prisma } = build(() =>
      Promise.resolve({ link: { id: 'old' } as never, created: false }),
    );
    creator.create
      .mockResolvedValueOnce({ link: { id: 'old' } as never, created: false })
      .mockResolvedValueOnce({ link: { id: 'l1' } as never, created: true });
    prisma.link.findFirst.mockReset();
    prisma.link.findFirst
      .mockResolvedValueOnce(null) // recent
      .mockResolvedValueOnce(null) // trashed key
      .mockResolvedValueOnce(null) // replayed link is not live
      .mockResolvedValue(ROW);
    const outcome = await tool.run(PRINCIPAL, { url: 'https://example.test/a' });
    expect(outcome).toMatchObject({ kind: MCP_TOOL_CALL_KIND.Ok, structured: { created: true } });
    expect(creator.create).toHaveBeenCalledTimes(2);
    expect(creator.create.mock.calls[1][1].idempotencyKey).not.toBe(
      creator.create.mock.calls[0][1].idempotencyKey,
    );
    expect(usage.releaseSave).not.toHaveBeenCalled();
  });

  it('refuses without creating anything when the daily cap is reached', async () => {
    const { tool, creator, usage } = build(() =>
      Promise.resolve({ link: { id: 'l1' } as never, created: true }),
    );
    usage.reserveSave.mockResolvedValue(false);
    const outcome = await tool.run(PRINCIPAL, { url: 'https://example.test/a' });
    expect(outcome.kind).toBe(MCP_TOOL_CALL_KIND.Error);
    expect(creator.create).not.toHaveBeenCalled();
  });
});
