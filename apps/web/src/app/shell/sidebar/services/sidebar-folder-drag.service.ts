import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import type { UiTreeReorderHover } from '@shelfmark/ui';
import type { NoDropHover } from '../../../features/links/models/no-drop-hover.interface';
import { NoDropToastService } from '../../../features/links/services/no-drop-toast.service';
import { FOLDER_NO_DROP_CURSOR_CLASS } from '../models/folder-no-drop-cursor-class.const';
import { FOLDER_NO_DROP_INSIDE_KEY } from '../models/folder-no-drop-inside-key.const';
import { FOLDER_NO_DROP_OUTSIDE_ID } from '../models/folder-no-drop-outside-id.const';
import { FOLDER_NO_DROP_OUTSIDE_KEY } from '../models/folder-no-drop-outside-key.const';
import { FOLDER_NO_DROP_PINNED_ID } from '../models/folder-no-drop-pinned-id.const';
import { FOLDER_NO_DROP_PINNED_KEY } from '../models/folder-no-drop-pinned-key.const';
import { FOLDER_NO_DROP_REASON_KEYS } from '../models/folder-no-drop-reason-keys.const';

/** `data-ui-tree-id` on the rows of `ui-tree` (libs/ui). */
const TREE_ROW_SELECTOR = '[data-ui-tree-id]';

/** The Pinned section of the sidebar. */
const PINNED_SELECTOR = 'app-sidebar-pinned';

const EMPTY_IDS: readonly string[] = [];

/**
 * A folder row of the sidebar tree is dragged (the link drag has its own `LinkDragService`). The
 * tree decides itself where the row lands among the folders; this service names the places outside
 * the folder tree that take no folder (the fixed rows above it, the Pinned section) and the
 * folder's own subfolders, so the row under the pointer shows the no-drop look and cursor and a
 * toast says why, once per place and drag (`NoDropToastService`, the link drag's toast). Every
 * other place that is no folder row or heading is one shared "outside" place; while the pointer is
 * on any no-drop place the root carries `FOLDER_NO_DROP_CURSOR_CLASS` (the no-drop cursor).
 */
@Service()
export class SidebarFolderDragService {
  private readonly doc = inject(DOCUMENT);
  private readonly reasons = inject(NoDropToastService);
  private readonly router = inject(Router);

  private readonly active = signal(false);
  /**
   * The place under the pointer that takes no folder, with the reason it shows. Equal by id, so a
   * pointer that stays on the same place changes nothing (no new arrays for the trees).
   */
  private readonly hover = signal<NoDropHover | null>(null, {
    equal: (a, b) => a?.id === b?.id,
  });
  /** The last pointer report, to test again when the list scrolls under a still pointer. */
  private last: UiTreeReorderHover | null = null;

  private readonly onScroll = (): void => {
    if (this.last) {
      this.move(this.last);
    }
  };

  constructor() {
    // A drag cut short by a navigation (the pointer is still down) leaves no mark behind.
    const navigation = this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.end();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      navigation.unsubscribe();
      this.end();
    });
  }

  /** Id of the fixed row under the pointer that takes no folder (`ui-tree` `noDropIds`). */
  readonly treeNoDropIds = computed<readonly string[]>(() => {
    const hover = this.hover();
    return hover && Object.hasOwn(FOLDER_NO_DROP_REASON_KEYS, hover.id) ? [hover.id] : EMPTY_IDS;
  });
  /** The pointer is over the Pinned section with a folder row: it shows the no-drop look. */
  readonly pinnedNoDrop = computed(() => this.hover()?.id === FOLDER_NO_DROP_PINNED_ID);

  /** A folder row drag began. */
  start(): void {
    this.reasons.clear();
    this.hover.set(null);
    this.active.set(true);
    // The autoscroll moves rows under a still pointer: the hit test runs again (capture: scroll does not bubble).
    this.doc.addEventListener('scroll', this.onScroll, true);
  }

  /** The pointer moved while the folder row is dragged. */
  move(event: UiTreeReorderHover): void {
    if (!this.active()) {
      return;
    }
    this.last = event;
    const hover = this.noDropAt(event);
    this.hover.set(hover);
    this.doc.documentElement.classList.toggle(FOLDER_NO_DROP_CURSOR_CLASS, hover !== null);
    if (hover) {
      this.reasons.explain(hover.id, hover.reasonKey);
    }
  }

  /** The drag ended (released): the looks and the toast go. */
  end(): void {
    this.doc.removeEventListener('scroll', this.onScroll, true);
    this.last = null;
    this.doc.documentElement.classList.remove(FOLDER_NO_DROP_CURSOR_CLASS);
    this.active.set(false);
    this.hover.set(null);
    this.reasons.clear();
  }

  private noDropAt({ point, refusedId, onPlace }: UiTreeReorderHover): NoDropHover | null {
    if (refusedId !== null) {
      return { id: refusedId, reasonKey: FOLDER_NO_DROP_INSIDE_KEY };
    }
    const element = this.doc.elementFromPoint(point.x, point.y);
    const id = element?.closest(TREE_ROW_SELECTOR)?.getAttribute('data-ui-tree-id');
    if (id && Object.hasOwn(FOLDER_NO_DROP_REASON_KEYS, id)) {
      return { id, reasonKey: FOLDER_NO_DROP_REASON_KEYS[id] };
    }
    if (element?.closest(PINNED_SELECTOR)) {
      return { id: FOLDER_NO_DROP_PINNED_ID, reasonKey: FOLDER_NO_DROP_PINNED_KEY };
    }
    // Anything else that is no place of the folder tree (the page, the top bar, the rest of the
    // sidebar, scrollbars and gaps; a folder tile takes links, not folders) is one "outside" place.
    // No element under the pointer (it left the window): nothing to say.
    return element && !onPlace
      ? { id: FOLDER_NO_DROP_OUTSIDE_ID, reasonKey: FOLDER_NO_DROP_OUTSIDE_KEY }
      : null;
  }
}
