import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { LINKS_SCOPE } from '../../../features/links/models/links-scope.const';
import { NoDropToastService } from '../../../features/links/services/no-drop-toast.service';
import { FOLDER_NO_DROP_INSIDE_KEY } from '../models/folder-no-drop-inside-key.const';
import { FOLDER_NO_DROP_PINNED_ID } from '../models/folder-no-drop-pinned-id.const';
import { FOLDER_NO_DROP_PINNED_KEY } from '../models/folder-no-drop-pinned-key.const';
import { FOLDER_NO_DROP_REASON_KEYS } from '../models/folder-no-drop-reason-keys.const';
import { SIDEBAR_REMINDERS_ID } from '../models/sidebar-reminders-id.const';
import { SIDEBAR_TODAY_ID } from '../models/sidebar-today-id.const';
import { SidebarFolderDragService } from './sidebar-folder-drag.service';

function setup() {
  const explain = vi.fn();
  const clear = vi.fn();
  TestBed.configureTestingModule({
    providers: [{ provide: NoDropToastService, useValue: { explain, clear } }],
  });
  const doc = TestBed.inject(DOCUMENT);
  const under = vi.fn<(x: number, y: number) => Element | null>(() => null);
  doc.elementFromPoint = under;
  const inside = (outer: HTMLElement): Element => {
    const child = doc.createElement('span');
    outer.appendChild(child);
    doc.body.appendChild(outer);
    return child;
  };
  const treeRow = (id: string) => {
    const row = doc.createElement('div');
    row.setAttribute('data-ui-tree-id', id);
    return inside(row);
  };
  const pinned = () => inside(doc.createElement('app-sidebar-pinned'));
  const at = (refusedId: string | null = null) => ({ point: { x: 5, y: 5 }, refusedId });
  return {
    drag: TestBed.inject(SidebarFolderDragService),
    explain,
    clear,
    under,
    treeRow,
    pinned,
    at,
  };
}

describe('SidebarFolderDragService', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it.each(Object.keys(FOLDER_NO_DROP_REASON_KEYS))(
    'marks the fixed row %s while a folder is over it and says why once',
    (id) => {
      const { drag, explain, under, treeRow, at } = setup();
      under.mockReturnValue(treeRow(id));
      drag.start();
      drag.move(at());
      expect(drag.treeNoDropIds()).toEqual([id]);
      expect(drag.pinnedNoDrop()).toBe(false);
      expect(explain).toHaveBeenCalledWith(id, FOLDER_NO_DROP_REASON_KEYS[id]);
    },
  );

  it('gives Today the Reminders text', () => {
    expect(FOLDER_NO_DROP_REASON_KEYS[SIDEBAR_TODAY_ID]).toBe(
      FOLDER_NO_DROP_REASON_KEYS[SIDEBAR_REMINDERS_ID],
    );
  });

  it('marks the Pinned section, whatever is under the pointer in it', () => {
    const { drag, explain, under, pinned, at } = setup();
    under.mockReturnValue(pinned());
    drag.start();
    drag.move(at());
    expect(drag.pinnedNoDrop()).toBe(true);
    expect(drag.treeNoDropIds()).toEqual([]);
    expect(explain).toHaveBeenCalledWith(FOLDER_NO_DROP_PINNED_ID, FOLDER_NO_DROP_PINNED_KEY);
  });

  it('explains a descendant of the dragged folder, which the tree marks itself', () => {
    const { drag, explain, at } = setup();
    drag.start();
    drag.move(at('child'));
    expect(explain).toHaveBeenCalledWith('child', FOLDER_NO_DROP_INSIDE_KEY);
    expect(drag.treeNoDropIds()).toEqual([]);
  });

  it('names nothing over a folder row, the heading or empty space', () => {
    const { drag, explain, under, treeRow, at } = setup();
    drag.start();
    under.mockReturnValue(treeRow('some-folder-uuid'));
    drag.move(at());
    under.mockReturnValue(null);
    drag.move(at());
    expect(explain).not.toHaveBeenCalled();
    expect(drag.treeNoDropIds()).toEqual([]);
    expect(drag.pinnedNoDrop()).toBe(false);
  });

  it('forgets the marks when the pointer leaves, and everything when the drag ends', () => {
    const { drag, clear, under, treeRow, at } = setup();
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.start();
    drag.move(at());
    under.mockReturnValue(null);
    drag.move(at());
    expect(drag.treeNoDropIds()).toEqual([]);
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.move(at());
    drag.end();
    expect(drag.treeNoDropIds()).toEqual([]);
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it('ignores the pointer when no folder drag runs', () => {
    const { drag, explain, under, treeRow, at } = setup();
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.move(at());
    expect(explain).not.toHaveBeenCalled();
    expect(drag.treeNoDropIds()).toEqual([]);
  });
});
