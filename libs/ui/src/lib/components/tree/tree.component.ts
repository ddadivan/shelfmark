import { UiResizeDirective } from '../../directives/resize/resize.directive';
import { OVERLAY_SIDE } from '../../services/overlay/models/overlay-side.const';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { NgTemplateOutlet } from '@angular/common';
import { Tree, TreeItem, TreeItemGroup } from '@angular/aria/tree';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  afterRenderEffect,
  ElementRef,
  signal,
  effect,
  inject,
  input,
  output,
  viewChild,
  viewChildren,
} from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { FluidHoverDirective } from '../../directives/fluid-hover/fluid-hover.directive';
import { FolderColourDirective } from '../../directives/folder-colour/folder-colour.directive';
import { FOLDER_COLOUR } from '../folder-icon/models/folder-colour.const';
import { IconComponent } from '../icon/icon.component';
import { NumberFlowComponent } from '../number-flow/number-flow.component';
import { LongPressDirective } from '../../directives/long-press/long-press.directive';
import { RippleDirective } from '../../directives/ripple/ripple.directive';
import type { UiTreeContextMenuEvent } from './models/tree-context-menu-event.interface';
import type { UiTreeNode } from './models/tree-node.interface';
import type { UiTreeToggleEvent } from './models/tree-toggle-event.interface';
import { ICON_SIZE } from '../icon/models/icon-size.const';
import { ICON_NAMES } from '../icon/models/icon-names.const';
import type { IconName } from '../icon/models/icon-name.type';
import { TREE_TOP_DROP, TREE_TOP_DROP_ACTIVE } from './models/tree-top-drop.const';
import { TREE_DROP_OPEN_DELAY_MS } from './models/tree-drop-open-delay.const';
import type { TreeReorderDrop } from './models/tree-reorder-drop.interface';
import type { UiTreeReorderHover } from './models/tree-reorder-hover.interface';
import type { UiTreeReorderEvent } from './models/tree-reorder-event.interface';
import { UI_TREE_REORDER_TRIGGER } from './models/tree-reorder-trigger.const';
import type { UiTreeReorderTrigger } from './models/tree-reorder-trigger.type';
import { TreeReorderItemDirective } from './tree-reorder-item.directive';
import { TreeReorderListDirective } from './tree-reorder-list.directive';
import { TreeContextMenu } from './tree-context-menu';
import { TreeFocus } from './tree-focus';
import { reorderStep } from './tree-keys';
import { indexTreeNodes, treeRowPlaces } from './tree-nodes';
import { resolveMoveTarget } from './tree-move-target';
import type { TreeMoveTarget } from './models/tree-move-target.interface';
import type { TreeMoveHit } from './models/tree-move-hit.interface';
import { TREE_MOVE_KIND } from './models/tree-move-kind.const';
import { treeDropLine } from './tree-drop-line';
import { setReorderDropLine } from '../../utils/reorder-drop-line/reorder-drop-line';
import type { TreePoint } from './models/tree-point.interface';
import type { UiTreeMoveEvent } from './models/tree-move-event.interface';

/** The two targets are the same place and show the same indicator. */
function sameMoveTarget(a: TreeMoveTarget | null, b: TreeMoveTarget | null): boolean {
  return (
    a === b ||
    (a !== null &&
      b !== null &&
      a.kind === b.kind &&
      a.parentId === b.parentId &&
      a.rowId === b.rowId &&
      a.index === b.index &&
      a.anchor?.rowId === b.anchor?.rowId &&
      a.anchor?.edge === b.anchor?.edge)
  );
}

/**
 * Sidebar navigation: fixed entries, then a heading and the nested folder tree with counts, on
 * the Angular Aria tree in navigation mode (roving focus; Up / Down, Home / End, Right / Left
 * to open, close or step to the child / parent, typing to jump, Enter or a click to choose;
 * `aria-expanded`, `aria-level`, `aria-current` on the active row).
 *
 * A button with the `uiTreeHeadingAction` attribute is shown at the end of the heading row (for
 * example "Create a folder"); it is outside the tree element, which only allows rows.
 *
 * With `reorderable`, folder rows move by dragging a row with a mouse, or with a finger after a
 * short rest (CDK drag and drop for the mechanics: the card that follows the pointer, the touch
 * delay, autoscroll; a faint ghost marks the row's old place), or by Alt+Up / Alt+Down on the
 * focused row (siblings only, emits `reordered`, the row keeps focus). Where a dragged row lands
 * comes from the pointer alone, with one rule for every folder row at every level, collapsed or
 * open (`f` is the pointer's fraction of the row's height): above 0.25 it goes before that row,
 * as a child of the row's parent; from 0.25 to 0.75 it goes into the row, as its last child (the
 * row shows the drop highlight, a closed folder opens after a short rest); below 0.75 it goes
 * after the row, or, when the row is open and shows children, becomes their first child. Over the
 * heading (any element marked with the `data-ui-tree-top-drop` attribute, which gets
 * `data-ui-tree-top-drop-active` while it is the target) it goes to the top level. Before and
 * after show one reorder line at the target level, into shows the highlight, never both; a drop
 * in the row's own place shows nothing and does nothing. The row itself and its descendants take
 * nothing (the no-drop state). The same parent emits `reordered`, another parent emits `moved`
 * (with `index` for a place between rows, none for into and the heading, which append). The card
 * follows the pointer freely in both axes (`reorderMoved` reports the pointer, `reorderEnded` the release).
 *
 * Presentational: it emits `selected`, `toggled`, `contextMenu`, `reordered` and `moved`; the feature routes and opens
 * its `ui-menu` (`openAt(position)` for a right click, `openFrom(anchor)` for the "..." button
 * and Shift+F10 / the context-menu key). Every string comes in through an input.
 */
@Component({
  selector: 'ui-tree',
  imports: [
    ButtonComponent,
    FluidHoverDirective,
    FolderColourDirective,
    IconComponent,
    LongPressDirective,
    NgTemplateOutlet,
    NumberFlowComponent,
    RippleDirective,
    TooltipDirective,
    Tree,
    TreeItem,
    TreeItemGroup,
    TreeReorderItemDirective,
    TreeReorderListDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The heading row moves when the tree's width changes (a long label wraps).
  hostDirectives: [UiResizeDirective],
  host: {
    '(focusin)': 'focus.onFocusin($event)',
    '(focusout)': 'focus.onFocusout($event)',
  },
  templateUrl: './tree.component.html',
  styleUrls: [
    './tree.component.scss',
    './tree-drop.scss',
    './tree-reorder.scss',
    './tree-highlight.scss',
  ],
})
export class TreeComponent {
  /**
   * A tree destroyed mid-drag says the drag ended (the feature clears its marks). Registered before
   * the outputs exist: a destroyed output cannot emit, and destroy callbacks run in order.
   */
  private readonly endOnDestroy = inject(DestroyRef).onDestroy(() => {
    if (this.draggedId() !== null) {
      this.reorderEnded.emit();
    }
  });

  /** Folder tree, shown after the heading. Rows nest by `children`. */
  readonly nodes = input<readonly UiTreeNode[]>([]);
  /** Fixed entries before the folders (All links, Unsorted, Favorites); flat, no menu button. */
  readonly fixedNodes = input<readonly UiTreeNode[]>([]);
  /** `id` of the current row (`aria-current`); `null` for none. */
  readonly activeId = input<string | null>(null);
  /** Section heading above `nodes` (for example "Folders"). */
  readonly heading = input<string>();
  /** Accessible name of the tree. */
  readonly ariaLabel = input<string>();
  /**
   * Accessible name of each "..." button; `{name}` becomes the folder name, for example
   * "Actions for {name}". Without it folder rows have no button (right click and the keyboard
   * still work).
   */
  readonly menuLabel = input<string>();
  /** `id` of the folder whose menu is open: its button shows `aria-expanded="true"` and stays visible. */
  readonly menuNodeId = input<string | null>(null);
  /**
   * `id` of the row under a dragged item (drag and drop is the feature's): the row is highlighted,
   * shows `dropLabel` instead of its count, and a closed folder opens after
   * `TREE_DROP_OPEN_DELAY_MS`. Every row carries its id in `data-ui-tree-id` for hit testing.
   */
  readonly dropTargetId = input<string | null>(null);
  /**
   * Ids of rows that cannot take what is dragged (the feature passes them only while dragging):
   * they show a no-drop cursor and a muted state, never the drop highlight.
   */
  readonly noDropIds = input<readonly string[]>([]);
  /** Badge text on the drop target row ("Move here"); none when empty. */
  readonly dropLabel = input<string>();
  /**
   * Folder rows can be moved: dragged with a mouse or by touch after a rest of
   * `TREE_REORDER_TOUCH_DELAY_MS` and a move (a swipe scrolls, a hold opens the menu), or among
   * their siblings with Alt+Up / Alt+Down. The tree only emits `reordered` and `moved`; the
   * feature saves the result.
   */
  readonly reorderable = input(false, { transform: booleanAttribute });
  /** A folder row asks for another place among its siblings of the same parent (see `UiTreeReorderEvent`). */
  readonly reordered = output<UiTreeReorderEvent>();
  /** A folder row was dropped into another folder, on the heading or between rows of another parent (see `UiTreeMoveEvent`). */
  readonly moved = output<UiTreeMoveEvent>();
  /**
   * A pointer or touch drag of a folder row started. A long press may have opened the row menu
   * just before (press, hold, then move, as on iOS): the feature closes it here.
   */
  readonly reorderStarted = output<UiTreeNode>();
  /**
   * The pointer moved while a folder row is dragged, with the row under it that refuses the
   * dragged row (a descendant). The feature names the places outside the tree that take no folder.
   */
  readonly reorderMoved = output<UiTreeReorderHover>();
  /** The drag of a folder row ended (released, wherever it landed). */
  readonly reorderEnded = output<void>();
  /** A row was chosen (click, Enter). */
  readonly selected = output<UiTreeNode>();
  /** A folder opened or closed. */
  readonly toggled = output<UiTreeToggleEvent>();
  /** The folder menu was requested: right click, "..." button, Shift+F10 or the context-menu key. */
  readonly contextMenu = output<UiTreeContextMenuEvent>();

  protected readonly ICON_SIZE = ICON_SIZE;

  /**
   * The glyph of a folder row (Shelf NavItem): the filled folder by default, the person's own icon
   * from the set, or `null` for an emoji (drawn as text).
   */
  protected folderGlyph(icon: string | undefined): IconName | null {
    const name = !icon || icon === 'folder' ? 'folder-filled' : icon;
    return ICON_NAMES.find((candidate) => candidate === name) ?? null;
  }
  protected readonly FOLDER_COLOUR = FOLDER_COLOUR;
  /**
   * The row's "…" tooltip opens to the right, towards the content: below the row it would cover
   * the next row or the section header ("+" of Tags) and keep a resting pointer trapped on it.
   */
  protected readonly MORE_TOOLTIP_SIDE = OVERLAY_SIDE.Right;

  private readonly tree = viewChild.required<Tree<string>>(Tree);
  private readonly items = viewChildren<TreeItem<string>>(TreeItem);
  private readonly resize = inject(UiResizeDirective);
  private readonly section = viewChild<ElementRef<HTMLElement>>('section');
  /** Top of the heading row inside the host; the action button is placed there. */
  protected readonly actionTop = signal(0);
  /** Height of the text area of the heading row: the action is centred on it, not on the padding. */
  protected readonly actionHeight = signal(0);

  protected readonly focus = new TreeFocus(this.tree, this.items, () => [
    this.fixedNodes(),
    this.nodes(),
  ]);
  protected readonly menu = new TreeContextMenu((event) => this.contextMenu.emit(event));

  protected readonly selectedValue = computed(() => {
    const id = this.activeId();
    return id === null ? [] : [id];
  });

  private readonly nodesById = computed(() => indexTreeNodes(this.fixedNodes(), this.nodes()));
  private readonly places = computed(() => treeRowPlaces(this.nodes()));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The top-level drop zone that shows the active state now (set by the tree, outside its own view). */
  private activeZone: Element | null = null;
  /** The folder row being dragged, `null` otherwise. */
  private readonly draggedId = signal<string | null>(null);
  /** Where a release would move the dragged row, `null` for a plain reorder or no move. */
  protected readonly moveTarget = signal<TreeMoveTarget | null>(null, { equal: sameMoveTarget });
  /** Row that shows the drop state: the feature's `dropTargetId`, or the folder a row is dragged into. */
  protected readonly dropId = computed(() => {
    const target = this.moveTarget();
    return target?.kind === TREE_MOVE_KIND.Into && target.rowId !== null
      ? target.rowId
      : this.dropTargetId();
  });
  /** The row that cannot take the dragged row (a descendant) while the pointer is on it. */
  protected readonly refusedId = computed(() => {
    const target = this.moveTarget();
    return target?.kind === TREE_MOVE_KIND.Refused ? target.rowId : null;
  });

  constructor() {
    // A tree destroyed mid-drag leaves no mark on the top-level zone it does not own.
    inject(DestroyRef).onDestroy(() => this.setMoveTarget(null, null));
    afterRenderEffect(() => {
      this.heading();
      this.fixedNodes();
      this.resize.size();
      this.measureHeading();
    });
    // Drag and drop: a closed folder under the drop target opens after a short rest.
    effect((onCleanup) => {
      const id = this.dropId();
      if (id === null) {
        return;
      }
      const timer = setTimeout(() => {
        const item = this.focus.item(id);
        if (item && this.nodesById().get(id)?.children?.length && !item.expanded()) {
          item.expanded.set(true);
        }
      }, TREE_DROP_OPEN_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /**
   * Opens the collapsed folders above the row `id`, so it is visible (and `focusRow` can reach
   * it). Does nothing for an unknown row or one that is already shown.
   */
  revealRow(id: string): void {
    this.focus.reveal(id);
  }

  /**
   * Moves focus to the row `id`. Returns `false` (and moves nothing) when there is no such row
   * or it is hidden inside a collapsed folder.
   */
  focusRow(id: string): boolean {
    return this.focus.focus(id);
  }

  /**
   * Gives focus back to the row nearest to `id` after that row went away (removed, or moved under
   * a collapsed folder): the row itself when it is still visible, else its nearest visible
   * ancestor, else (a removed row) the parent it had, its previous sibling, and last the first
   * row. Returns the id of the row that took focus, or `null` when the tree has no row.
   */
  restoreFocusNear(id: string): string | null {
    return this.focus.restoreNear(id);
  }

  /** Reads where the heading row is (it moves with the fixed rows above it and their size). */
  private measureHeading(): void {
    const section = this.section()?.nativeElement;
    if (section) {
      const style = getComputedStyle(section);
      const paddingTop = parseFloat(style.paddingTop);
      this.actionTop.set(section.offsetTop + paddingTop);
      this.actionHeight.set(section.clientHeight - paddingTop - parseFloat(style.paddingBottom));
    }
  }

  protected onValueChange(ids: readonly string[]): void {
    const node = this.nodesById().get(ids.at(-1) ?? '');
    if (!node || node.id === this.activeId()) {
      return;
    }
    this.selected.emit(node);
    // The Aria tree keeps what was clicked as its own value. The active row is the host's call
    // (the route): put it back, or an action row ("Send feedback") stays marked as current.
    // The echo of this reset is the active row again, which the guard above ignores.
    this.tree().value.set([...this.selectedValue()]);
  }

  /** `id` of the count element of a row, or `null` for a row without a count. */
  protected countId(itemId: string, node: UiTreeNode): string | null {
    return node.count === undefined && !node.note ? null : `${itemId}-count`;
  }

  /** The row is named by its name, its dot label, then its count or drop badge (never by its children). */
  protected labelledBy(itemId: string, node: UiTreeNode): string {
    // The drop target's badge replaces the count, in the name too ("Recipes Move here").
    if (this.dropId() === node.id && this.dropLabel()) {
      return `${itemId}-name ${itemId}-drop`;
    }
    const name = node.dot ? `${itemId}-name ${itemId}-dot` : `${itemId}-name`;
    const count = this.countId(itemId, node);
    return count ? `${name} ${count}` : name;
  }

  protected menuButtonLabel(node: UiTreeNode): string {
    return (this.menuLabel() ?? '').replace('{name}', () => node.name);
  }

  /** Twisty click: toggles without choosing the row (the Aria click handler never sees it). */
  protected onTwist(
    event: Event,
    expanded: { update(fn: (value: boolean) => boolean): void },
  ): void {
    event.stopPropagation();
    expanded.update((value) => !value);
  }

  /**
   * Keys the row handles itself: Alt+Up / Alt+Down move a folder among its siblings (with
   * `reorderable`); the context-menu key, Shift+F10 and Alt+Enter open the folder menu. Keys that
   * come from the "..." button inside the row never reach the Aria tree (Enter would choose the
   * roving row, Space is blocked, letters would start a typeahead).
   */
  protected onKeydown(
    event: KeyboardEvent,
    node: UiTreeNode,
    row: HTMLElement,
    folder: boolean,
  ): void {
    if (folder && event.target === row && this.reorderByKey(event, node)) {
      return;
    }
    if (folder && this.menu.fromKey(event, node, row)) {
      return;
    }
    if (event.target !== row) {
      event.stopPropagation();
    }
  }

  /** A row drag started: no row menu until it is dropped, and the feature hears of it. */
  protected onReorderStarted(id: string): void {
    this.menu.dragging = true;
    this.draggedId.set(id);
    const node = this.nodesById().get(id);
    if (node) {
      this.reorderStarted.emit(node);
    }
  }

  /** A drag ended: the row lands where the pointer is (`resolveMoveTarget`), CDK's index is not used. */
  protected onDropped(drop: TreeReorderDrop): void {
    this.menu.dragging = false;
    const { target } = this.targetAt(drop.point);
    this.draggedId.set(null);
    this.setMoveTarget(null, null);
    this.reorderEnded.emit();
    const node = this.nodesById().get(drop.id);
    if (!node || !target || target.kind === TREE_MOVE_KIND.Refused) {
      return;
    }
    const from = this.places().get(node.id)?.parent ?? null;
    if (
      target.kind === TREE_MOVE_KIND.Between &&
      target.index !== undefined &&
      target.parentId === from
    ) {
      this.emitReorder(node.id, from, target.index, UI_TREE_REORDER_TRIGGER.Pointer);
      return;
    }
    this.moved.emit(
      target.kind === TREE_MOVE_KIND.Between
        ? { node, parentId: target.parentId, index: target.index }
        : { node, parentId: target.parentId },
    );
    // The folder that took the row opens, so the moved row is where the eye is.
    if (target.parentId !== null) {
      this.focus.item(target.parentId)?.expanded.set(true);
    }
  }

  /** The pointer moved while a folder row is dragged: where it would land, and the one indicator for it. */
  protected onPointerMoved(point: TreePoint): void {
    const { target, zone, onPlace } = this.targetAt(point);
    this.setMoveTarget(target, zone);
    this.reorderMoved.emit({
      point,
      onPlace,
      refusedId: target?.kind === TREE_MOVE_KIND.Refused ? target.rowId : null,
    });
  }

  /** Sets the target, marks the top-level zone (it lives outside the tree) and draws or clears the line. */
  private setMoveTarget(target: TreeMoveTarget | null, zone: Element | null): void {
    const shown = target?.kind === TREE_MOVE_KIND.Into && target.rowId === null ? zone : null;
    // The same place again (most pointer moves): the indicator is already right, no DOM writes.
    if (sameMoveTarget(this.moveTarget(), target) && shown === this.activeZone) {
      return;
    }
    this.moveTarget.set(target);
    if (shown !== this.activeZone) {
      this.activeZone?.removeAttribute(TREE_TOP_DROP_ACTIVE);
      shown?.setAttribute(TREE_TOP_DROP_ACTIVE, '');
      this.activeZone = shown;
    }
    const list = this.host.querySelector<HTMLElement>(':scope > .ui-tree__list');
    if (list) {
      setReorderDropLine(list, target?.anchor ? treeDropLine(list, target.anchor) : null);
    }
  }

  private targetAt(point: TreePoint): {
    target: TreeMoveTarget | null;
    zone: Element | null;
    onPlace: boolean;
  } {
    const dragged = this.draggedId();
    if (dragged === null || !this.reorderable()) {
      return { target: null, zone: null, onPlace: false };
    }
    const { hit, zone } = this.hitAt(point);
    const target = resolveMoveTarget(dragged, hit, this.places(), (parentId) =>
      this.siblingsOf(parentId),
    );
    return { target, zone, onPlace: hit.heading || hit.rowId !== null };
  }

  /**
   * What the pointer is over: the heading (a top-level zone), or the folder row at its height. A
   * point in the gap between rows, or a little off a row's edge, counts for the nearest row; the
   * dragged row's ghost counts as that row (its own place). Nothing outside the tree's width.
   */
  private hitAt(point: TreePoint): { hit: TreeMoveHit; zone: Element | null } {
    const none: TreeMoveHit = { rowId: null, heading: false, rowFraction: 0.5, rowOpen: false };
    const element = this.host.ownerDocument.elementFromPoint(point.x, point.y);
    const zone = element?.closest(`[${TREE_TOP_DROP}]`) ?? null;
    if (zone) {
      return { hit: { ...none, heading: true }, zone };
    }
    const box = this.host.getBoundingClientRect();
    if (point.x < box.left || point.x > box.right) {
      return { hit: none, zone: null };
    }
    const rows = this.host.querySelectorAll<HTMLElement>(
      '.ui-tree__row--folder:not(.ui-tree__row--ghost), .ui-tree__drop-slot',
    );
    let nearest: { row: HTMLElement; rect: DOMRect; distance: number } | null = null;
    for (const row of rows) {
      const rect = row.getBoundingClientRect();
      if (rect.height === 0 || row.closest('.ui-tree__children:not(.is-open)')) {
        continue;
      }
      const distance = Math.max(rect.top - point.y, point.y - rect.bottom, 0);
      if (distance <= rect.height / 2 && (!nearest || distance < nearest.distance)) {
        nearest = { row, rect, distance };
      }
    }
    if (!nearest) {
      return { hit: none, zone: null };
    }
    const { row, rect } = nearest;
    const ghost = row.classList.contains('ui-tree__drop-slot');
    const rowId = ghost ? this.draggedId() : (row.dataset['uiTreeId'] ?? null);
    return {
      hit: {
        rowId,
        heading: false,
        rowFraction: (point.y - rect.top) / rect.height,
        rowOpen: row.nextElementSibling?.classList.contains('is-open') ?? false,
      },
      zone: null,
    };
  }

  /** Alt+Up / Alt+Down on a folder row: one place up or down among its siblings. */
  private reorderByKey(event: KeyboardEvent, node: UiTreeNode): boolean {
    const step = reorderStep(event);
    if (!this.reorderable() || step === 0) {
      return false;
    }
    // Ours, also at the ends: Aria must not read Alt+arrow as a plain arrow.
    event.preventDefault();
    event.stopPropagation();
    const parentId = this.focus.parentOf(node.id);
    const siblings = this.siblingsOf(parentId);
    const from = siblings.findIndex((sibling) => sibling.id === node.id);
    const to = from + step;
    if (from >= 0 && to >= 0 && to < siblings.length) {
      this.focus.refocusAfterRender(node.id);
      this.emitReorder(node.id, parentId, to, UI_TREE_REORDER_TRIGGER.Keyboard);
    }
    return true;
  }

  private emitReorder(
    id: string,
    parentId: string | null,
    toIndex: number,
    trigger: UiTreeReorderTrigger,
  ): void {
    const siblings = this.siblingsOf(parentId);
    const fromIndex = siblings.findIndex((sibling) => sibling.id === id);
    if (fromIndex < 0) {
      return;
    }
    this.reordered.emit({
      node: siblings[fromIndex],
      parentId,
      fromIndex,
      toIndex,
      total: siblings.length,
      trigger,
    });
  }

  /** The folder rows under `parentId` (`null` = the top level) as they are now. */
  private siblingsOf(parentId: string | null): readonly UiTreeNode[] {
    return parentId === null ? this.nodes() : (this.nodesById().get(parentId)?.children ?? []);
  }
}
