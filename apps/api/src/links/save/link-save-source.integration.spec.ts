import { randomUUID } from 'node:crypto';
import {
  AI_ENDPOINT,
  LINK_SAVE_SOURCE,
  type FolderResponse,
  type LinkResponse,
  type LinkSaveSource,
} from '@shelfmark/contracts';
import { AwaitableDeferrer } from '../../../test-utils/awaitable-deferrer';
import { createAuthTestApp } from '../../../test-utils/auth-test-app';
import { createIsolationUsers } from '../../../test-utils/isolation/create-isolation-users';
import { asUser } from '../../../test-utils/isolation/test-agent';
import type { AuthTestApp } from '../../../test-utils/models/auth-test-app.interface';
import type { IsolationUsers } from '../../../test-utils/models/isolation-users.interface';
import type { TestAgent } from '../../../test-utils/models/test-agent.interface';
import { resetRateLimits } from '../../../test-utils/reset-rate-limits';
import { seedLink } from '../../../test-utils/seed-link';
import { AiBackgroundService } from '../../ai/background/ai-background.service';
import { AI_ENV } from '../../ai/models/ai-env.const';
import { LinksBatchService } from '../links-batch.service';
import { LinksWriteService } from '../links-write.service';

/** What each way of saving does on its own (`linkSavePolicy`), as the user sees it. */
interface SourceCase {
  source: LinkSaveSource;
  /** The rule's folder is applied (the request names no folder). */
  ruleFolder: boolean;
  /** The rule's tags are applied. */
  ruleTags: boolean;
  /** The folder named by the request is kept. */
  requestFolder: boolean;
  /** An AI job is enqueued while AI is on. */
  job: boolean;
}

const CASES: readonly SourceCase[] = [
  {
    source: LINK_SAVE_SOURCE.Web,
    ruleFolder: true,
    ruleTags: true,
    requestFolder: true,
    job: true,
  },
  {
    source: LINK_SAVE_SOURCE.Extension,
    ruleFolder: true,
    ruleTags: true,
    requestFolder: true,
    job: true,
  },
  {
    source: LINK_SAVE_SOURCE.Mcp,
    ruleFolder: true,
    ruleTags: true,
    requestFolder: true,
    job: true,
  },
  {
    source: LINK_SAVE_SOURCE.Import,
    ruleFolder: false,
    ruleTags: true,
    requestFolder: true,
    job: false,
  },
  {
    source: LINK_SAVE_SOURCE.Shared,
    ruleFolder: false,
    ruleTags: true,
    requestFolder: false,
    job: true,
  },
];

/** How a save is made: one link through the single create, or one item of a batch. */
type SaveShape = 'single' | 'batch';
const SHAPES: readonly SaveShape[] = ['single', 'batch'];

const RULE_DOMAIN = 'ruled.example';

describe('link save sources (auto-tag pipeline)', () => {
  let t: AuthTestApp;
  let users: IsolationUsers;
  let a: TestAgent;
  const deferrer = new AwaitableDeferrer();

  beforeAll(async () => {
    t = await createAuthTestApp({
      env: { [AI_ENV.FullAccessEmails]: undefined },
      overrides: [{ provide: AiBackgroundService, useValue: deferrer }],
    });
  });

  beforeEach(async () => {
    resetRateLimits(t.app);
    users = await createIsolationUsers(t);
    a = asUser(t.app, users.owner);
  });

  afterEach(async () => {
    deferrer.clear();
    await t.db.truncateAll();
  });

  afterAll(async () => {
    await t.close();
  });

  const turnOn = (settings: object = {}) =>
    a
      .patch(AI_ENDPOINT.Settings)
      .send({ enabled: true, meaningSearch: false, ...settings })
      .expect(200);
  const folder = async (name: string): Promise<string> =>
    ((await a.post('/api/folders').send({ name }).expect(201)).body as FolderResponse).id;
  const row = (id: string) =>
    t.db.prisma.link.findUniqueOrThrow({
      where: { id },
      include: { tags: { include: { tag: true } } },
    });
  const tagsOf = async (id: string): Promise<string[]> =>
    (await row(id)).tags.map((entry) => entry.tag.name).sort();
  const jobs = () => t.db.prisma.aiJob.count();

  /** Saves one link as `source`, either way. */
  const save = async (
    shape: SaveShape,
    source: LinkSaveSource,
    url: string,
    extra: { folderId?: string; applyRules?: boolean } = {},
  ): Promise<LinkResponse> => {
    const userId = users.owner.userId;
    const body = { title: 'Design systems', ...extra };
    if (shape === 'single') {
      const { link } = await t.app
        .get(LinksWriteService)
        .create(userId, { url, ...body }, { source });
      return link;
    }
    const { response } = await t.app.get(LinksBatchService).create(
      userId,
      {
        items: [{ url, idempotencyKey: randomUUID(), title: body.title }],
        ...(extra.folderId === undefined ? {} : { folderId: extra.folderId }),
        ...(extra.applyRules === undefined ? {} : { applyRules: extra.applyRules }),
      },
      { source },
    );
    const [link] = response.links;
    if (!link) throw new Error('batch saved nothing');
    return link;
  };

  /** A rule for `RULE_DOMAIN` (folder and one tag), an own tag `design` and a folder `Design`. */
  const world = async () => {
    const ruleFolder = await folder('Rule folder');
    const design = await folder('Design');
    const picked = await folder('Picked');
    await t.db.prisma.linkRule.create({
      data: {
        userId: users.owner.userId,
        domain: RULE_DOMAIN,
        folderId: ruleFolder,
        tagNames: ['rule-tag'],
      },
    });
    await seedLink(t.db.prisma, users.owner.userId, { title: 'Tagged design', tags: ['design'] });
    return { ruleFolder, design, picked };
  };

  describe.each(SHAPES)('%s save', (shape) => {
    describe.each(CASES)('$source', (c) => {
      it(`applies the rule ${c.ruleFolder ? 'folder and ' : ''}tags${c.ruleFolder ? '' : ' (never its folder)'}`, async () => {
        const { ruleFolder } = await world();
        const saved = await save(shape, c.source, `https://${RULE_DOMAIN}/page`);
        expect(saved.folderId).toBe(c.ruleFolder ? ruleFolder : null);
        expect(await tagsOf(saved.id)).toEqual(c.ruleTags ? ['rule-tag'] : []);
        // AI is off: no job for any source.
        expect(await jobs()).toBe(0);
        expect(deferrer.size).toBe(0);
      });

      it('keeps a folder of the request only where the source allows it', async () => {
        const { picked } = await world();
        const saved = await save(shape, c.source, `https://${RULE_DOMAIN}/page`, {
          folderId: picked,
        });
        expect(saved.folderId).toBe(c.requestFolder ? picked : null);
        expect(await tagsOf(saved.id)).toEqual(['rule-tag']);
      });

      it('lets the request turn the rules off, never on', async () => {
        const { ruleFolder } = await world();
        const saved = await save(shape, c.source, `https://${RULE_DOMAIN}/page`, {
          applyRules: false,
        });
        expect(saved.folderId).toBeNull();
        expect(saved.folderId).not.toBe(ruleFolder);
        expect(await tagsOf(saved.id)).toEqual([]);
      });

      it(`${c.job ? 'enqueues' : 'does not enqueue'} an AI job while AI is on (Suggest: chips only)`, async () => {
        await turnOn({ folderMode: 'suggest', tagsMode: 'suggest' });
        await world();
        const saved = await save(shape, c.source, 'https://plain.example/page');
        expect(await jobs()).toBe(c.job ? 1 : 0);
        expect(saved.aiStatus).toBe(c.job ? 'pending' : null);
        await deferrer.flush();
        const stored = await row(saved.id);
        // Suggest never applies anything on its own.
        expect(stored.folderId).toBeNull();
        expect(stored.tags).toEqual([]);
        const chips = await t.db.prisma.linkSuggestion.count({ where: { linkId: saved.id } });
        expect(chips > 0).toBe(c.job);
      });

      it(`${c.job ? 'fills' : 'leaves'} folder and own tags in Automatic mode, never creating a tag`, async () => {
        await turnOn({ folderMode: 'auto', tagsMode: 'auto' });
        const { design } = await world();
        const tagCount = () => t.db.prisma.tag.count({ where: { userId: users.owner.userId } });
        const before = await tagCount();
        const saved = await save(shape, c.source, 'https://plain.example/page');
        await deferrer.flush();
        const stored = await row(saved.id);
        if (c.job) {
          // The user's own tag `design` is preferred over a new one; the folder is the user's own.
          // A shared copy stays in Unsorted against AI too (`folderSet`).
          expect(stored.folderId).toBe(c.source === LINK_SAVE_SOURCE.Shared ? null : design);
          expect(stored.tags.map((entry) => entry.tag.name)).toEqual(['design']);
        } else {
          expect(stored.folderId).toBeNull();
          expect(stored.tags).toEqual([]);
        }
        expect(await tagCount()).toBe(before);
      });

      it('enqueues nothing when AI is off in the settings', async () => {
        await turnOn({ enabled: false });
        await world();
        await save(shape, c.source, 'https://plain.example/page');
        expect(await jobs()).toBe(0);
        expect(deferrer.size).toBe(0);
      });

      it('never sets saved_via (only the MCP tool does)', async () => {
        await world();
        const saved = await save(shape, c.source, 'https://plain.example/page');
        expect(saved.savedVia).toBeNull();
        expect((await row(saved.id)).savedVia).toBeNull();
      });
    });
  });

  it('keeps the rule tags in Automatic mode: a link with tags gets no AI tags, only the folder', async () => {
    await turnOn({ folderMode: 'auto', tagsMode: 'auto' });
    const { design } = await world();
    // `Design systems` would get the own tag `design`, but the rule already set the tags.
    const saved = await save('single', LINK_SAVE_SOURCE.Web, `https://${RULE_DOMAIN}/page`);
    await deferrer.flush();
    expect(await tagsOf(saved.id)).toEqual(['rule-tag']);
    // The rule's folder was set at save time, so AI leaves the folder alone as well.
    expect((await row(saved.id)).folderId).not.toBe(design);
  });

  it.each(SHAPES)(
    'saves a shared copy in Unsorted even with a foreign folder id (%s)',
    async (shape) => {
      await world();
      const foreign = (
        await asUser(t.app, users.intruder)
          .post('/api/folders')
          .send({ name: 'Theirs' })
          .expect(201)
      ).body as FolderResponse;
      const saved = await save(shape, LINK_SAVE_SOURCE.Shared, 'https://plain.example/x', {
        folderId: foreign.id,
      });
      expect(saved.folderId).toBeNull();
      expect((await row(saved.id)).folderId).toBeNull();
    },
  );
});
