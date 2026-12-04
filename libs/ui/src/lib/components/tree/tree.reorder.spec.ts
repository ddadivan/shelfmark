import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { axeViolations } from '../../../testing/axe';
import { KEYBOARD_KEY } from '../../models/keyboard';
import { LONG_PRESS_DURATION_MS } from '../../directives/long-press/models/long-press.const';
import type { UiTreeContextMenuEvent } from './models/tree-context-menu-event.interface';
import type { UiTreeNode } from './models/tree-node.interface';
import { TREE_REORDER_TOUCH_DELAY_MS } from './models/tree-reorder-touch-delay.const';
import type { UiTreeMoveEvent } from './models/tree-move-event.interface';
import type { UiTreeReorderHover } from './models/tree-reorder-hover.interface';
import type { UiTreeReorderEvent } from './models/tree-reorder-event.interface';
import { UI_TREE_REORDER_TRIGGER } from './models/tree-reorder-trigger.const';
import { TREE_STORY_FIXED } from './stories/tree-story-fixed.const';
import { TREE_STORY_ID } from './stories/tree-story-id.const';
import { TREE_STORY_NAME } from './stories/tree-story-name.const';
import { TREE_STORY_NESTED } from './stories/tree-story-nested.const';
import { TreeComponent } from './tree.component';
import { TreeReorderListDirective } from './tree-reorder-list.directive';

@Component({
  imports: [TreeComponent],
  template: `
    <ui-tree
      ariaLabel="Library"
      heading="Folders"
      menuLabel="Actions for {name}"
      [fixedNodes]="fixed"
      [nodes]="nodes()"
      [reorderable]="reorderable()"
      (reordered)="reordered.push($event)"
      (moved)="moves.push($event)"
      (reorderStarted)="started.push($event)"
      (reorderMoved)="hovers.push($event)"
      (reorderEnded)="ends = ends + 1"
      (contextMenu)="menus.push($event)"
    />
  `,
})
class ReorderHostComponent {
  readonly fixed = TREE_STORY_FIXED;
  readonly nodes = signal<readonly UiTreeNode[]>(TREE_STORY_NESTED);
  readonly reorderable = signal(true);
  readonly reordered: UiTreeReorderEvent[] = [];
  readonly moves: UiTreeMoveEvent[] = [];
  readonly started: UiTreeNode[] = [];
  readonly hovers: UiTreeReorderHover[] = [];
  ends = 0;
  readonly menus: UiTreeContextMenuEvent[] = [];
}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 3; i++) {
    fixture.detectChanges();
    TestBed.tick();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function setup() {
  const fixture = TestBed.createComponent(ReorderHostComponent);
  document.body.appendChild(fixture.nativeElement);
  await settle(fixture);
  const root = fixture.nativeElement as HTMLElement;
  const host = fixture.componentInstance;
  const tree = fixture.debugElement.query(By.directive(TreeComponent))
    .componentInstance as TreeComponent;
  const row = (name: string): HTMLElement => {
    const found = Array.from(root.querySelectorAll<HTMLElement>('[role="treeitem"]')).find(
      (el) => el.querySelector('.ui-tree__name')?.textContent === name,
    );
    if (!found) {
      throw new Error(`No tree item named ${name}`);
    }
    return found;
  };
  /** Focuses the row (as the Aria tree's active row) and presses a key on it. */
  const press = async (name: string, key: string, init: KeyboardEventInit = {}) => {
    const target = row(name);
    const id = target.getAttribute('data-ui-tree-id') ?? '';
    tree.focusRow(id);
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    document.activeElement?.dispatchEvent(event);
    await settle(fixture);
    return event;
  };
  const focusedName = () =>
    document.activeElement?.querySelector('.ui-tree__name')?.textContent ?? null;
  return { fixture, root, host, tree, row, press, focusedName };
}

describe('TreeComponent reorder', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('Alt+ArrowDown on a top-level folder asks for the next place and keeps focus', async () => {
    const { host, press, focusedName } = await setup();
    const event = await press(TREE_STORY_NAME.Work, KEYBOARD_KEY.ArrowDown, { altKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(host.reordered).toHaveLength(1);
    expect(host.reordered[0]).toMatchObject({
      parentId: null,
      fromIndex: 0,
      toIndex: 1,
      total: 3,
      trigger: UI_TREE_REORDER_TRIGGER.Keyboard,
    });
    expect(host.reordered[0].node.id).toBe(TREE_STORY_ID.Work);
    // Aria did not read it as a plain ArrowDown (that would focus Angular, the first child).
    expect(focusedName()).toBe(TREE_STORY_NAME.Work);
  });

  it('Alt+ArrowUp on a subfolder counts among its siblings only', async () => {
    const { host, press } = await setup();
    await press(TREE_STORY_NAME.Courses, KEYBOARD_KEY.ArrowUp, { altKey: true });
    expect(host.reordered).toHaveLength(1);
    expect(host.reordered[0]).toMatchObject({
      parentId: TREE_STORY_ID.Work,
      fromIndex: 1,
      toIndex: 0,
      total: 2,
    });
  });

  it('asks for nothing past the ends and still keeps Aria from moving focus', async () => {
    const { host, press, focusedName } = await setup();
    await press(TREE_STORY_NAME.Work, KEYBOARD_KEY.ArrowUp, { altKey: true });
    expect(focusedName()).toBe(TREE_STORY_NAME.Work);
    await press(TREE_STORY_NAME.Recipes, KEYBOARD_KEY.ArrowDown, { altKey: true });
    expect(focusedName()).toBe(TREE_STORY_NAME.Recipes);
    expect(host.reordered).toEqual([]);
  });

  it('ignores fixed rows, other modifiers and a tree that is not reorderable', async () => {
    const { host, fixture, press, focusedName } = await setup();
    await press(TREE_STORY_NAME.All, KEYBOARD_KEY.ArrowDown, { altKey: true });
    await press(TREE_STORY_NAME.Work, KEYBOARD_KEY.ArrowDown, { altKey: true, shiftKey: true });
    await press(TREE_STORY_NAME.Work, KEYBOARD_KEY.ArrowDown, { altKey: true, ctrlKey: true });
    expect(host.reordered).toEqual([]);

    host.reorderable.set(false);
    await settle(fixture);
    await press(TREE_STORY_NAME.Clothes, KEYBOARD_KEY.ArrowDown, { altKey: true });
    expect(host.reordered).toEqual([]);
    // A plain ArrowDown still walks the tree.
    await press(TREE_STORY_NAME.Clothes, KEYBOARD_KEY.ArrowDown);
    expect(focusedName()).toBe(TREE_STORY_NAME.Recipes);
  });

  it('gives focus back to the moved row once the new order is drawn', async () => {
    const { host, fixture, press, focusedName } = await setup();
    await press(TREE_STORY_NAME.Clothes, KEYBOARD_KEY.ArrowUp, { altKey: true });
    const [work, clothes, recipes] = TREE_STORY_NESTED;
    host.nodes.set([clothes, work, recipes]);
    await settle(fixture);
    expect(focusedName()).toBe(TREE_STORY_NAME.Clothes);
    // The next Alt+Down starts from the new place.
    await press(TREE_STORY_NAME.Clothes, KEYBOARD_KEY.ArrowDown, { altKey: true });
    expect(host.reordered.at(-1)).toMatchObject({ fromIndex: 0, toIndex: 1 });
  });

  it('starts a touch drag after a short rest, before the long press opens the menu (#315)', async () => {
    const { row } = await setup();
    expect(TREE_REORDER_TOUCH_DELAY_MS).toBeGreaterThan(0);
    expect(TREE_REORDER_TOUCH_DELAY_MS).toBeLessThan(LONG_PRESS_DURATION_MS);
    // CDK makes a handle `touch-action: none`; a swipe on a row must still scroll the list.
    expect(row(TREE_STORY_NAME.Work).style.touchAction).toBe('pan-y');
    expect(row(TREE_STORY_NAME.Courses).style.touchAction).toBe('pan-y');
  });

  it('says when a row drag starts and opens no row menu until it is dropped', async () => {
    const { host, fixture, row } = await setup();
    const top = fixture.debugElement
      .queryAll(By.directive(TreeReorderListDirective))
      .map((debug) => debug.injector.get(TreeReorderListDirective))[0];
    const menuAt = () =>
      row(TREE_STORY_NAME.Clothes).dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 9, clientY: 9 }),
      );

    top.started.emit(TREE_STORY_ID.Clothes);
    expect(host.started.map((node) => node.id)).toEqual([TREE_STORY_ID.Clothes]);
    menuAt();
    expect(host.menus).toEqual([]);

    top.dropped.emit({ id: TREE_STORY_ID.Clothes, point: { x: 0, y: 0 } });
    menuAt();
    expect(host.menus).toHaveLength(1);
    expect(host.menus[0].node.id).toBe(TREE_STORY_ID.Clothes);
  });

  describe('dropping a dragged folder (one pointer rule on every row)', () => {
    const ROW = 36;
    const WIDTH = 240;
    const line = (root: HTMLElement) => {
      const list = root.querySelector<HTMLElement>('ui-tree > ul.ui-tree__list');
      const shown = list?.classList.contains('ui-drop-line--shown') ?? false;
      return {
        shown,
        top: Number.parseFloat(list?.style.getPropertyValue('--ui-drop-line-top') ?? ''),
        left: Number.parseFloat(list?.style.getPropertyValue('--ui-drop-line-left') ?? ''),
        width: Number.parseFloat(list?.style.getPropertyValue('--ui-drop-line-width') ?? ''),
      };
    };

    /**
     * jsdom has no layout: folder rows are stacked ROW px tall (the rows in closed folders have
     * no height), the tree is WIDTH px wide at x = 0.
     */
    const realRect = Element.prototype.getBoundingClientRect;
    function stubLayout(root: HTMLElement) {
      const rects = new Map<Element, DOMRect>();
      const visible = Array.from(
        root.querySelectorAll<HTMLElement>('.ui-tree__row--folder'),
      ).filter((row) => !row.closest('.ui-tree__children:not(.is-open)'));
      const rect = (top: number, height: number, width = WIDTH, left = 0) =>
        ({
          top,
          bottom: top + height,
          left,
          right: left + width,
          width,
          height,
          x: left,
          y: top,
          toJSON: () => ({}),
        }) as DOMRect;
      Element.prototype.getBoundingClientRect = function (this: Element) {
        const found = rects.get(this);
        if (found) {
          return found;
        }
        if (this.matches('.ui-tree__folder')) {
          // The glyph starts 20px in, a further 16px for every level.
          const level = Number(this.closest('.ui-tree__row')?.getAttribute('aria-level') ?? '1');
          return rect(0, 20, 20, 20 + (level - 1) * 16);
        }
        const index = visible.indexOf(this as HTMLElement);
        if (index >= 0) {
          return rect(100 + index * (ROW + 1), ROW);
        }
        if (this.matches('.ui-tree__row--folder')) {
          return rect(0, 0);
        }
        return rect(0, 1000);
      };
      rects.set(root.querySelector('ui-tree') as Element, rect(0, 1000));
      const rowTop = (name: string) => {
        const row = Array.from(root.querySelectorAll<HTMLElement>('.ui-tree__row--folder')).find(
          (el) => el.querySelector('.ui-tree__name')?.textContent === name,
        );
        return 100 + visible.indexOf(row as HTMLElement) * (ROW + 1);
      };
      return { rowTop };
    }

    /** Starts a drag of `name` and holds the pointer at `fraction` of the row `over` (or at `y`). */
    async function dragOver(name: string, over: string, fraction: number, x = 10) {
      const ctx = await setup();
      const { rowTop } = stubLayout(ctx.root);
      document.elementFromPoint = () => null;
      const list = ctx.fixture.debugElement
        .queryAll(By.directive(TreeReorderListDirective))
        .map((debug) => debug.injector.get(TreeReorderListDirective))[0];
      const id = ctx.row(name).getAttribute('data-ui-tree-id') ?? '';
      list.started.emit(id);
      const y = rowTop(over) + fraction * ROW;
      const move = async (to: number) => {
        list.pointerMoved.emit({ x, y: to });
        await settle(ctx.fixture);
      };
      await move(y);
      const drop = async () => {
        list.dropped.emit({ id, point: { x, y } });
        await settle(ctx.fixture);
      };
      return { ...ctx, list, id, rowTop, y, drop, move };
    }

    afterEach(() => {
      Reflect.deleteProperty(document, 'elementFromPoint');
      Element.prototype.getBoundingClientRect = realRect;
    });

    it('moves a top-level folder between two children of an open folder, with the line indented', async () => {
      const { host, root, rowTop, drop } = await dragOver(
        TREE_STORY_NAME.Recipes,
        TREE_STORY_NAME.Angular,
        0.9,
      );
      const shown = line(root);
      expect(shown.shown).toBe(true);
      // In the gap under Angular (a level-2 row): one rem in, the row's end stays.
      expect(shown.top).toBeCloseTo(rowTop(TREE_STORY_NAME.Angular) + ROW + 0.5);
      expect(shown.left).toBeGreaterThan(0);
      expect(shown.width).toBeLessThan(WIDTH);
      expect(root.querySelector('.ui-tree__row--drop')).toBeNull();

      await drop();
      expect(host.moves).toHaveLength(1);
      expect(host.moves[0]).toMatchObject({ parentId: TREE_STORY_ID.Work, index: 1 });
      expect(host.moves[0].node.id).toBe(TREE_STORY_ID.Recipes);
      expect(host.reordered).toEqual([]);
      expect(line(root).shown).toBe(false);
    });

    it('moves a child out to the top level, next to a folder, with the line under the top-level glyph', async () => {
      const { host, root, rowTop, drop } = await dragOver(
        TREE_STORY_NAME.Angular,
        TREE_STORY_NAME.Clothes,
        0.9,
      );
      const shown = line(root);
      expect(shown.left).toBe(20);
      expect(shown.width).toBe(WIDTH - 20);
      expect(shown.top).toBeCloseTo(rowTop(TREE_STORY_NAME.Clothes) + ROW + 0.5);
      await drop();
      expect(host.moves[0]).toMatchObject({ parentId: null, index: 2 });
      expect(host.moves[0].node.id).toBe(TREE_STORY_ID.Angular);
    });

    it('puts a folder first in an open folder when the pointer is on the bottom of its row', async () => {
      const { host, root, rowTop, drop } = await dragOver(
        TREE_STORY_NAME.Recipes,
        TREE_STORY_NAME.Work,
        0.9,
      );
      // The line is where the children start (before Angular), at the children's level.
      expect(line(root).top).toBeCloseTo(rowTop(TREE_STORY_NAME.Angular) - 0.5);
      expect(line(root).left).toBeGreaterThan(0);
      await drop();
      expect(host.moves[0]).toMatchObject({ parentId: TREE_STORY_ID.Work, index: 0 });
    });

    it('nests into the middle of a row with the highlight and no line', async () => {
      const { host, root, row, drop } = await dragOver(
        TREE_STORY_NAME.Recipes,
        TREE_STORY_NAME.Angular,
        0.5,
      );
      expect(row(TREE_STORY_NAME.Angular).classList).toContain('ui-tree__row--drop');
      expect(line(root).shown).toBe(false);
      await drop();
      expect(host.moves).toHaveLength(1);
      expect(host.moves[0].parentId).toBe(TREE_STORY_ID.Angular);
      expect(host.moves[0].index).toBeUndefined();
      expect(row(TREE_STORY_NAME.Angular).classList).not.toContain('ui-tree__row--drop');
    });

    it('swaps the line for the highlight and back as the pointer moves over one row', async () => {
      const { root, row, rowTop, move } = await dragOver(
        TREE_STORY_NAME.Recipes,
        TREE_STORY_NAME.Work,
        0.1,
      );
      expect(line(root).shown).toBe(true);
      expect(root.querySelector('.ui-tree__row--drop')).toBeNull();
      await move(rowTop(TREE_STORY_NAME.Work) + ROW / 2);
      expect(line(root).shown).toBe(false);
      expect(row(TREE_STORY_NAME.Work).classList).toContain('ui-tree__row--drop');
      await move(rowTop(TREE_STORY_NAME.Work) + ROW - 1);
      expect(line(root).shown).toBe(true);
      expect(root.querySelector('.ui-tree__row--drop')).toBeNull();
    });

    it('reorders among siblings up and down with a pointer reorder of that parent', async () => {
      const up = await dragOver(TREE_STORY_NAME.Courses, TREE_STORY_NAME.Angular, 0.1);
      await up.drop();
      expect(up.host.moves).toEqual([]);
      expect(up.host.reordered).toHaveLength(1);
      expect(up.host.reordered[0]).toMatchObject({
        parentId: TREE_STORY_ID.Work,
        fromIndex: 1,
        toIndex: 0,
        total: 2,
        trigger: UI_TREE_REORDER_TRIGGER.Pointer,
      });
      document.body.replaceChildren();

      const down = await dragOver(TREE_STORY_NAME.Work, TREE_STORY_NAME.Recipes, 0.9);
      await down.drop();
      expect(down.host.reordered[0]).toMatchObject({
        parentId: null,
        fromIndex: 0,
        toIndex: 2,
        total: 3,
      });
    });

    it('uses the pointer, not CDK sorted index: over the children of an open sibling it nests into a child', async () => {
      const { host, drop } = await dragOver(TREE_STORY_NAME.Recipes, TREE_STORY_NAME.Courses, 0.5);
      await drop();
      expect(host.moves[0]).toMatchObject({ parentId: TREE_STORY_ID.Courses });
      expect(host.reordered).toEqual([]);
    });

    it('uses the nearest row in the gap between rows', async () => {
      const { root, rowTop, move } = await dragOver(
        TREE_STORY_NAME.Recipes,
        TREE_STORY_NAME.Angular,
        0.5,
      );
      // Between Angular (level 2) and Courses (level 2): half a pixel into the 1px gap.
      await move(rowTop(TREE_STORY_NAME.Angular) + ROW + 0.4);
      expect(line(root).shown).toBe(true);
      expect(line(root).top).toBeCloseTo(rowTop(TREE_STORY_NAME.Angular) + ROW + 0.5);
    });

    it('shows no-drop on a descendant of the dragged row and drops nothing there', async () => {
      const { host, root, row, drop } = await dragOver(
        TREE_STORY_NAME.Work,
        TREE_STORY_NAME.Angular,
        0.9,
      );
      expect(row(TREE_STORY_NAME.Angular).classList).toContain('ui-tree__row--no-drop');
      expect(row(TREE_STORY_NAME.Angular).getAttribute('aria-disabled')).toBe('true');
      expect(line(root).shown).toBe(false);
      await drop();
      expect(host.moves).toEqual([]);
      expect(host.reordered).toEqual([]);
    });

    it('reports the pointer, and the refusing row only over a descendant of the dragged row', async () => {
      const { host, id, move, rowTop } = await dragOver(
        TREE_STORY_NAME.Work,
        TREE_STORY_NAME.Angular,
        0.5,
      );
      expect(host.hovers.at(-1)).toMatchObject({
        point: { x: 10 },
        refusedId: TREE_STORY_ID.Angular,
        onPlace: true,
      });
      await move(rowTop(TREE_STORY_NAME.Clothes) + 18);
      expect(host.hovers.at(-1)).toMatchObject({ refusedId: null, onPlace: true });
      // Far from every row, and beside the tree: no place.
      await move(rowTop(TREE_STORY_NAME.Clothes) + 600);
      expect(host.hovers.at(-1)?.onPlace).toBe(false);
      expect(id).toBe(TREE_STORY_ID.Work);
    });

    it('says when the drag ends, also on a refused drop and on a drop outside the tree', async () => {
      // Refused: a descendant of the dragged row.
      const refused = await dragOver(TREE_STORY_NAME.Work, TREE_STORY_NAME.Angular, 0.5);
      expect(refused.host.ends).toBe(0);
      await refused.drop();
      expect(refused.host.ends).toBe(1);
      expect(refused.host.moves).toEqual([]);
      document.body.replaceChildren();

      // Outside the tree's width.
      const outside = await dragOver(TREE_STORY_NAME.Recipes, TREE_STORY_NAME.Angular, 0.5, 500);
      await outside.drop();
      expect(outside.host.ends).toBe(1);
      expect(outside.host.moves).toEqual([]);
    });

    it('says the drag ended when the tree is destroyed mid-drag', async () => {
      const { fixture, tree } = await dragOver(TREE_STORY_NAME.Work, TREE_STORY_NAME.Clothes, 0.5);
      const ended = vi.fn();
      tree.reorderEnded.subscribe(ended);
      fixture.destroy();
      expect(ended).toHaveBeenCalledTimes(1);
    });

    it('says nothing when a tree without a drag is destroyed', async () => {
      const { fixture, tree } = await setup();
      const ended = vi.fn();
      tree.reorderEnded.subscribe(ended);
      fixture.destroy();
      expect(ended).not.toHaveBeenCalled();
    });

    it('shows nothing and does nothing for the place the row already has', async () => {
      // Clothes sits before Recipes: before Recipes and after Work's last child.. both are its own place.
      const { host, root, drop } = await dragOver(
        TREE_STORY_NAME.Clothes,
        TREE_STORY_NAME.Recipes,
        0.1,
      );
      expect(line(root).shown).toBe(false);
      expect(root.querySelector('.ui-tree__row--drop')).toBeNull();
      await drop();
      expect(host.moves).toEqual([]);
      expect(host.reordered).toEqual([]);
    });

    it('does nothing when the pointer is outside the tree width or far from every row', async () => {
      const outside = await dragOver(TREE_STORY_NAME.Recipes, TREE_STORY_NAME.Angular, 0.5, 500);
      expect(outside.root.querySelector('.ui-tree__row--drop')).toBeNull();
      await outside.drop();
      expect(outside.host.moves).toEqual([]);
      expect(outside.host.reordered).toEqual([]);
      document.body.replaceChildren();

      const far = await dragOver(TREE_STORY_NAME.Recipes, TREE_STORY_NAME.Recipes, 0.5);
      await far.move(far.rowTop(TREE_STORY_NAME.Recipes) + 400);
      await far.drop();
      expect(far.host.moves).toEqual([]);
    });

    it('takes a subfolder to the top level on a marked zone and marks it while it is the target', async () => {
      const zone = document.createElement('div');
      zone.setAttribute('data-ui-tree-top-drop', '');
      document.body.appendChild(zone);
      const { host, move, drop, y } = await dragOver(
        TREE_STORY_NAME.Angular,
        TREE_STORY_NAME.Recipes,
        0.5,
      );
      document.elementFromPoint = () => zone;
      await move(y);
      expect(zone.hasAttribute('data-ui-tree-top-drop-active')).toBe(true);

      await drop();
      expect(host.moves[0]).toMatchObject({ parentId: null });
      expect(host.moves[0].index).toBeUndefined();
      expect(zone.hasAttribute('data-ui-tree-top-drop-active')).toBe(false);
    });

    it('leaves no mark on the top-level zone when the tree is destroyed mid-drag', async () => {
      const zone = document.createElement('div');
      zone.setAttribute('data-ui-tree-top-drop', '');
      document.body.appendChild(zone);
      const { fixture, move, y } = await dragOver(
        TREE_STORY_NAME.Angular,
        TREE_STORY_NAME.Recipes,
        0.5,
      );
      document.elementFromPoint = () => zone;
      await move(y);
      expect(zone.hasAttribute('data-ui-tree-top-drop-active')).toBe(true);
      fixture.destroy();
      expect(zone.hasAttribute('data-ui-tree-top-drop-active')).toBe(false);
    });

    it('draws nothing for a tree that is not reorderable', async () => {
      const ctx = await setup();
      ctx.host.reorderable.set(false);
      await settle(ctx.fixture);
      const { rowTop } = stubLayout(ctx.root);
      document.elementFromPoint = () => null;
      const list = ctx.fixture.debugElement
        .queryAll(By.directive(TreeReorderListDirective))
        .map((debug) => debug.injector.get(TreeReorderListDirective))[0];
      list.started.emit(TREE_STORY_ID.Recipes);
      list.pointerMoved.emit({ x: 10, y: rowTop(TREE_STORY_NAME.Angular) + 1 });
      await settle(ctx.fixture);
      expect(line(ctx.root).shown).toBe(false);
    });
  });

  it('has no axe violations', async () => {
    const { root } = await setup();
    expect(await axeViolations(root)).toEqual([]);
  });
});
