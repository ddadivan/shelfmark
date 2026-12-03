import { DOCUMENT } from '@angular/common';
import { computed, inject, Service, signal } from '@angular/core';
import type { UiTreeReorderHover } from '@shelfmark/ui';
import type { NoDropHover } from '../../../features/links/models/no-drop-hover.interface';
import { NoDropToastService } from '../../../features/links/services/no-drop-toast.service';
import { FOLDER_NO_DROP_INSIDE_KEY } from '../models/folder-no-drop-inside-key.const';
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
 * toast says why, once per place and drag (`NoDropToastService`, the link drag's toast).
 */
@Service()
export class SidebarFolderDragService {
  private readonly doc = inject(DOCUMENT);
  private readonly reasons = inject(NoDropToastService);

  private readonly active = signal(false);
  /** The place under the pointer that takes no folder, with the reason it shows. */
  private readonly hover = signal<NoDropHover | null>(null);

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
  }

  /** The pointer moved while the folder row is dragged. */
  move(event: UiTreeReorderHover): void {
    if (!this.active()) {
      return;
    }
    const hover = this.noDropAt(event);
    this.hover.set(hover);
    if (hover) {
      this.reasons.explain(hover.id, hover.reasonKey);
    }
  }

  /** The drag ended (released): the looks and the toast go. */
  end(): void {
    this.active.set(false);
    this.hover.set(null);
    this.reasons.clear();
  }

  private noDropAt({ point, refusedId }: UiTreeReorderHover): NoDropHover | null {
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
    return null;
  }
}
