import { LINK_LIMIT, MCP_ERROR_MESSAGE, MCP_LIMIT, TAG_LIMIT } from '@shelfmark/contracts';
import { FOLDER_REF_KIND } from '../models/folder-ref-kind.const';
import type { McpFolderNode } from '../models/mcp-folder-node.interface';
import type { McpPrincipal } from '../models/mcp-principal.interface';
import { MCP_TOOL_CALL_KIND } from '../models/mcp-tool-call-kind.const';
import { toMcpTokenAccess } from '../tokens/to-mcp-token-access';
import { McpToolRegistry } from './mcp-tool.registry';
import { resolveFolderRef } from './resolve-folder-ref';
import { saveDedupeKey } from './save-dedupe-key';
import { SaveLinkTool } from './save-link.tool';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const WINDOW = MCP_LIMIT.SaveDedupeMinutes * 60_000;

const node = (id: string, name: string, path: string): McpFolderNode => ({
  id,
  name,
  parentId: null,
  path,
});

describe('resolveFolderRef', () => {
  const a = '0192e3a0-0000-7000-8000-00000000000a';
  const b = '0192e3a0-0000-7000-8000-00000000000b';
  const c = '0192e3a0-0000-7000-8000-00000000000c';
  const nodes = [
    node(a, 'Reading', 'Reading'),
    node(b, 'Rust', 'Reading / Rust'),
    node(c, 'Rust', 'Work / Rust'),
  ];

  it('finds a folder by id, full path and unique name, ignoring case and spacing', () => {
    expect(resolveFolderRef(nodes, a)).toEqual({ kind: FOLDER_REF_KIND.Found, id: a });
    expect(resolveFolderRef(nodes, 'reading/rust')).toEqual({ kind: FOLDER_REF_KIND.Found, id: b });
    expect(resolveFolderRef(nodes, ' READING ')).toEqual({ kind: FOLDER_REF_KIND.Found, id: a });
  });

  it('refuses an ambiguous name and a name or id the user does not have', () => {
    expect(resolveFolderRef(nodes, 'Rust')).toEqual({ kind: FOLDER_REF_KIND.Ambiguous });
    expect(resolveFolderRef(nodes, 'Nope')).toEqual({ kind: FOLDER_REF_KIND.Missing });
    expect(resolveFolderRef(nodes, '0192e3a0-0000-7000-8000-0000000000ff')).toEqual({
      kind: FOLDER_REF_KIND.Missing,
    });
    expect(resolveFolderRef([], 'Reading')).toEqual({ kind: FOLDER_REF_KIND.Missing });
  });
});

describe('saveDedupeKey', () => {
  const now = new Date('2026-12-01T10:00:00Z');

  it('is a well formed UUID, stable inside a window and different for other users or addresses', () => {
    const key = saveDedupeKey('u1', 'https://a.test/', now, WINDOW);
    expect(key).toMatch(UUID);
    expect(saveDedupeKey('u1', 'https://a.test/', new Date(now.getTime() + 1000), WINDOW)).toBe(
      key,
    );
    expect(saveDedupeKey('u2', 'https://a.test/', now, WINDOW)).not.toBe(key);
    expect(saveDedupeKey('u1', 'https://b.test/', now, WINDOW)).not.toBe(key);
    expect(
      saveDedupeKey('u1', 'https://a.test/', new Date(now.getTime() + WINDOW), WINDOW),
    ).not.toBe(key);
  });
});

describe('SaveLinkTool.parse', () => {
  const tool = new SaveLinkTool(
    {} as ConstructorParameters<typeof SaveLinkTool>[0],
    {} as ConstructorParameters<typeof SaveLinkTool>[1],
    {} as ConstructorParameters<typeof SaveLinkTool>[2],
  );
  const ok = (args: Record<string, unknown>) => {
    const parsed = tool.parse(args);
    if (parsed.kind !== MCP_TOOL_CALL_KIND.Ok) throw new Error(`refused: ${parsed.message}`);
    return parsed.value;
  };
  const refused = (args: Record<string, unknown>) => tool.parse(args).kind;

  it('narrows the arguments: scheme added, text trimmed, tags normalized', () => {
    expect(
      ok({
        url: ' example.com/a ',
        title: ' T ',
        note: 'line\nbreak',
        folder: ' A / B ',
        tags: [' Rust  Lang '],
      }),
    ).toEqual({
      url: 'https://example.com/a',
      title: 'T',
      note: 'line\nbreak',
      folder: 'A / B',
      tags: ['Rust-Lang'],
    });
    expect(ok({ url: 'https://example.com' })).toEqual({ url: 'https://example.com' });
  });

  it('refuses bad input with a fixed text', () => {
    const long = 'x'.repeat(LINK_LIMIT.UrlMax + 1);
    for (const args of [
      {},
      { url: 5 },
      { url: '' },
      { url: 'javascript:alert(1)' },
      { url: 'ftp://example.com' },
      { url: 'https://user:pw@example.com' },
      { url: `https://example.com/${long}` },
      { url: 'https://example.com', extra: 1 },
      { url: 'https://example.com', title: '' },
      { url: 'https://example.com', title: 3 },
      { url: 'https://example.com', title: 'a\u0000b' },
      { url: 'https://example.com', title: 'x'.repeat(LINK_LIMIT.TitleMax + 1) },
      { url: 'https://example.com', note: 'x'.repeat(LINK_LIMIT.NoteMax + 1) },
      { url: 'https://example.com', note: 'a\u0000b' },
      { url: 'https://example.com', folder: '' },
      { url: 'https://example.com', folder: 'x'.repeat(MCP_LIMIT.FolderRefMax + 1) },
      { url: 'https://example.com', tags: 'rust' },
      { url: 'https://example.com', tags: [''] },
      { url: 'https://example.com', tags: [1] },
      { url: 'https://example.com', tags: ['x'.repeat(TAG_LIMIT.NameMax + 1)] },
      {
        url: 'https://example.com',
        tags: Array.from({ length: LINK_LIMIT.TagsMax + 1 }, (_, i) => `t${i}`),
      },
    ]) {
      expect(refused(args), JSON.stringify(args).slice(0, 80)).toBe(MCP_TOOL_CALL_KIND.Invalid);
    }
  });
});

describe('McpToolRegistry scopes', () => {
  const read: McpPrincipal = {
    userId: 'u',
    tokenId: 't',
    tokenName: 'Token',
    includeNotes: false,
    access: 'read',
  };
  const save: McpPrincipal = { ...read, access: 'save' };
  const plain = { definition: { name: 'x' } };
  const saveTool = {
    definition: { name: 'save_link' },
    requiredAccess: 'save' as const,
    parse: vi.fn(() => ({ kind: MCP_TOOL_CALL_KIND.Ok, value: {} })),
    run: vi.fn(() => Promise.resolve({ kind: MCP_TOOL_CALL_KIND.Ok, structured: {}, count: 1 })),
  };
  const registry = new McpToolRegistry(
    { ...plain, definition: { name: 'search_links' }, parse: vi.fn(), run: vi.fn() } as never,
    { ...plain, definition: { name: 'get_link' }, parse: vi.fn(), run: vi.fn() } as never,
    { ...plain, definition: { name: 'list_folders' }, parse: vi.fn(), run: vi.fn() } as never,
    { ...plain, definition: { name: 'list_tags' }, parse: vi.fn(), run: vi.fn() } as never,
    { ...plain, definition: { name: 'get_highlights' }, parse: vi.fn(), run: vi.fn() } as never,
    saveTool as never,
  );

  it('lists save_link only for save tokens', () => {
    expect(registry.definitions(read).map((d) => d.name)).toEqual([
      'search_links',
      'get_link',
      'list_folders',
      'list_tags',
      'get_highlights',
    ]);
    expect(registry.definitions(save).map((d) => d.name)).toContain('save_link');
  });

  it('refuses a read token before parsing or running anything, and runs it for a save token', async () => {
    expect(await registry.call('save_link', read, { url: 'x' })).toEqual({
      kind: MCP_TOOL_CALL_KIND.Error,
      message: MCP_ERROR_MESSAGE.SaveNotAllowed,
    });
    expect(saveTool.parse).not.toHaveBeenCalled();
    expect(saveTool.run).not.toHaveBeenCalled();
    expect((await registry.call('save_link', save, {})).kind).toBe(MCP_TOOL_CALL_KIND.Ok);
    expect(await registry.call('delete_link', save, {})).toEqual({
      kind: MCP_TOOL_CALL_KIND.Unknown,
    });
  });
});

describe('toMcpTokenAccess', () => {
  it('fails closed to read', () => {
    expect(toMcpTokenAccess('save')).toBe('save');
    expect(toMcpTokenAccess('read')).toBe('read');
    expect(toMcpTokenAccess('admin')).toBe('read');
    expect(toMcpTokenAccess('')).toBe('read');
  });
});
