import { inject, Service } from '@angular/core';
import { STORAGE_KEY } from '../../../core/storage/models/storage-key.const';
import { SessionScope } from '../../../core/auth/session-scope.service';
import { SafeStorage } from '../../../core/storage/safe-storage.service';
import { FOLDER_SHAPE_FOLDERS_MAX } from '../models/folder-shape-folders-max.const';
import { FOLDER_SHAPE_SLOTS_MAX } from '../models/folder-shape-slots-max.const';

/**
 * How many subfolders each folder page showed the last time (folder id to count in
 * `localStorage`), for the room they take above the cards. The subfolders come from the folder
 * list, which answers after the page has started, and a chip row moves the feed by 64px when it
 * arrives: the in-app skeleton (`LibraryFeedService.subfolderSlots`) and `public/boot-skeleton.js`
 * hold the row from this count. The breadcrumb trail needs no entry: every folder page has one, so
 * its room is known from the address. Never read as data: the folder list stays the truth.
 */
@Service()
export class FolderShapeCache {
  private readonly storage = inject(SafeStorage);
  private shape = this.read();

  constructor() {
    // The key is removed with the session (`USER_STORAGE_KEYS`); the copy in memory goes too, so the
    // next user's first `remember` does not write this user's folders back.
    inject(SessionScope).onEnd(() => {
      this.shape = {};
    });
  }

  /** The subfolder count the folder had last time, 0 when unknown or none (capped). */
  subfolders(folderId: string): number {
    return Math.min(this.shape[folderId] ?? 0, FOLDER_SHAPE_SLOTS_MAX);
  }

  /** Keeps the count of a folder that was shown with its folder list loaded. */
  remember(folderId: string, subfolders: number): void {
    if ((this.shape[folderId] ?? 0) === subfolders) {
      return;
    }
    const next = { ...this.shape };
    delete next[folderId];
    if (subfolders > 0) {
      next[folderId] = subfolders;
    }
    const ids = Object.keys(next);
    for (const old of ids.slice(0, Math.max(0, ids.length - FOLDER_SHAPE_FOLDERS_MAX))) {
      delete next[old];
    }
    this.shape = next;
    this.storage.setJson(STORAGE_KEY.FolderShape, next);
  }

  private read(): Record<string, number> {
    const stored = this.storage.getJsonValue(STORAGE_KEY.FolderShape);
    const shape: Record<string, number> = {};
    if (stored !== null && typeof stored === 'object' && !Array.isArray(stored)) {
      for (const [id, count] of Object.entries(stored)) {
        if (typeof count === 'number' && Number.isInteger(count) && count > 0) {
          shape[id] = count;
        }
      }
    }
    return shape;
  }
}
