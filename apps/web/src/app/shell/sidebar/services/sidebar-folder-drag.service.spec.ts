import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { ToastService, type ToastOptions } from '@shelfmark/ui';
import { Subject } from 'rxjs';
import { LINKS_SCOPE } from '../../../features/links/models/links-scope.const';
import { NoDropToastService } from '../../../features/links/services/no-drop-toast.service';
import { FOLDER_NO_DROP_INSIDE_KEY } from '../models/folder-no-drop-inside-key.const';
import { FOLDER_NO_DROP_PINNED_ID } from '../models/folder-no-drop-pinned-id.const';
import { FOLDER_NO_DROP_PINNED_KEY } from '../models/folder-no-drop-pinned-key.const';
import { FOLDER_NO_DROP_REASON_KEYS } from '../models/folder-no-drop-reason-keys.const';
import { SIDEBAR_REMINDERS_ID } from '../models/sidebar-reminders-id.const';
import { SIDEBAR_TODAY_ID } from '../models/sidebar-today-id.const';
import { SidebarFolderDragService } from './sidebar-folder-drag.service';

function setup(realToast = false) {
  const explain = vi.fn();
  const clear = vi.fn();
  const events = new Subject<unknown>();
  const shown: ToastOptions[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { events } },
      ...(realToast
        ? [
            { provide: TranslocoService, useValue: { translate: (key: string) => key } },
            {
              provide: ToastService,
              useValue: {
                show: (options: ToastOptions) => {
                  shown.push(options);
                  return { dismiss: () => undefined };
                },
              },
            },
          ]
        : [{ provide: NoDropToastService, useValue: { explain, clear } }]),
    ],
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
    events,
    shown,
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

  it('ends the drag when a navigation starts', () => {
    const { drag, clear, under, treeRow, at, events } = setup();
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.start();
    drag.move(at());
    expect(drag.treeNoDropIds()).toEqual([LINKS_SCOPE.All]);
    events.next(new NavigationStart(1, '/links'));
    expect(drag.treeNoDropIds()).toEqual([]);
    expect(clear).toHaveBeenCalledTimes(2);
    // Later moves are ignored until a new drag starts.
    drag.move(at());
    expect(drag.treeNoDropIds()).toEqual([]);
  });

  it('ends the drag when the service goes away mid-drag', () => {
    const { drag, clear, under, treeRow, at } = setup();
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.start();
    drag.move(at());
    TestBed.resetTestingModule();
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it('keeps the same array while the pointer stays on the same place', () => {
    const { drag, under, treeRow, at } = setup();
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.start();
    drag.move(at());
    const ids = drag.treeNoDropIds();
    drag.move({ point: { x: 9, y: 9 }, refusedId: null });
    expect(drag.treeNoDropIds()).toBe(ids);
    under.mockReturnValue(null);
    drag.move(at());
    drag.move(at());
    expect(drag.treeNoDropIds()).toBe(drag.treeNoDropIds());
    expect(drag.treeNoDropIds()).toHaveLength(0);
  });

  it('tests again when a list scrolls under a still pointer', () => {
    const { drag, under, treeRow, at } = setup();
    under.mockReturnValue(null);
    drag.start();
    drag.move(at());
    expect(drag.treeNoDropIds()).toEqual([]);
    under.mockReturnValue(treeRow(LINKS_SCOPE.Favorites));
    document.body.dispatchEvent(new Event('scroll'));
    expect(drag.treeNoDropIds()).toEqual([LINKS_SCOPE.Favorites]);
    drag.end();
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    document.body.dispatchEvent(new Event('scroll'));
    expect(drag.treeNoDropIds()).toEqual([]);
  });

  it('shows the toast once per place and drag, and again after a new drag starts', () => {
    const { drag, under, treeRow, at, shown } = setup(true);
    drag.start();
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.move(at());
    drag.move(at());
    under.mockReturnValue(treeRow(LINKS_SCOPE.Favorites));
    drag.move(at());
    under.mockReturnValue(treeRow(LINKS_SCOPE.All));
    drag.move(at());
    expect(shown.map((toast) => toast.title)).toEqual([
      FOLDER_NO_DROP_REASON_KEYS[LINKS_SCOPE.All],
      FOLDER_NO_DROP_REASON_KEYS[LINKS_SCOPE.Favorites],
    ]);
    drag.end();
    drag.start();
    drag.move(at());
    expect(shown).toHaveLength(3);
  });
});
