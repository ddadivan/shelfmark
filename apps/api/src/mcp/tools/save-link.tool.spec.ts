import { ConflictException, InternalServerErrorException } from '@nestjs/common';
import type { CreateLinkResult } from '../../links/models/create-link-result.interface';
import { MCP_TOOL_CALL_KIND } from '../models/mcp-tool-call-kind.const';
import { SaveLinkTool } from './save-link.tool';

const PRINCIPAL = { userId: 'u1', tokenId: 't1', includeNotes: false, access: 'save' as const };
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
    const creator = { create: vi.fn(create) };
    const usage = {
      reserveSave: vi.fn().mockResolvedValue(true),
      releaseSave: vi.fn().mockResolvedValue(undefined),
    };
    const tool = new SaveLinkTool(prisma as never, creator as never, usage as never);
    return { tool, creator, usage };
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
    const { tool, usage } = build(() =>
      Promise.reject(new ConflictException('Link limit reached')),
    );
    expect(await tool.run(PRINCIPAL, { url: 'https://example.test/a' })).toEqual({
      kind: MCP_TOOL_CALL_KIND.Error,
      message: 'Link limit reached',
    });
    expect(usage.releaseSave).toHaveBeenCalledTimes(1);
  });

  it('gives the save back and rethrows a server error without leaking it into the result', async () => {
    const { tool, usage } = build(() => Promise.reject(new InternalServerErrorException('boom')));
    await expect(tool.run(PRINCIPAL, { url: 'https://example.test/a' })).rejects.toThrow('boom');
    expect(usage.releaseSave).toHaveBeenCalledTimes(1);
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
