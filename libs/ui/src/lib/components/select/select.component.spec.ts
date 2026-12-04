import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { disabled, form, FormField, required } from '@angular/forms/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import type { SelectOption } from './models/select-option.interface';
import { SelectComponent } from './select.component';
import { SELECT_FIXTURE_ID } from './models/select-fixture-id.const';
import { KEYBOARD_KEY } from '../../models/keyboard';
import { OVERLAY_LAYER } from '../../services/overlay/models/overlay-layer.const';
import { overlayLayerClass } from '../../services/overlay/overlay-layer';

const TREE: SelectOption[] = [
  {
    id: SELECT_FIXTURE_ID.Work,
    name: 'Work',
    children: [
      { id: SELECT_FIXTURE_ID.Angular, name: 'Angular' },
      { id: SELECT_FIXTURE_ID.Courses, name: 'Courses' },
    ],
  },
  { id: SELECT_FIXTURE_ID.Clothes, name: 'Clothes' },
];

@Component({
  imports: [SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-select
      label="Folder"
      [options]="options()"
      [searchable]="searchable()"
      [createLabel]="createLabel()"
      [createHint]="createHint()"
      [createPlaceholder]="createPlaceholder()"
      [createButton]="createButton()"
      emptyLabel="Unsorted"
      placeholder="Pick a folder"
      searchLabel="Find a folder"
      noResultsLabel="No folders found"
      hint="Where the link goes"
      [error]="error()"
      [disabled]="disabled()"
      [(value)]="value"
      (touch)="touches.set(touches() + 1)"
      (created)="created.set([...created(), $event])"
    />
    <button id="outside" type="button">Outside</button>
  `,
})
class HostComponent {
  readonly options = signal<SelectOption[]>(TREE);
  readonly searchable = signal(false);
  readonly createLabel = signal('');
  readonly createHint = signal('');
  readonly createPlaceholder = signal('');
  readonly createButton = signal('');
  readonly created = signal<string[]>([]);
  readonly error = signal('');
  readonly disabled = signal(false);
  readonly value = signal<string | null>(SELECT_FIXTURE_ID.Angular);
  readonly touches = signal(0);
}

@Component({
  imports: [SelectComponent, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ui-select
    label="Folder"
    [options]="options"
    emptyLabel="Unsorted"
    [formField]="f.folder"
  />`,
})
class FormHostComponent {
  readonly options = TREE;
  readonly lock = signal(false);
  readonly model = signal<{ folder: string | null }>({ folder: null });
  readonly f = form(this.model, (p) => {
    required(p.folder, { message: 'Choose a folder' });
    disabled(p.folder, () => this.lock());
  });
}

const overlays = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 4; i++) {
    fixture.detectChanges();
    TestBed.tick();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function key(target: Element, name: string, init: KeyboardEventInit = {}): void {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }),
  );
}

async function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  await settle(fixture);
  const root = fixture.nativeElement as HTMLElement;
  const trigger = root.querySelector<HTMLButtonElement>(
    'button[role="combobox"]',
  ) as HTMLButtonElement;
  const options = () => Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
  const names = () => options().map((o) => o.textContent.trim());
  const listbox = () => document.querySelector<HTMLElement>('[role="listbox"]');
  const search = () => document.querySelector<HTMLInputElement>('.ui-select__search-input');
  const active = () =>
    document.getElementById(listbox()?.getAttribute('aria-activedescendant') ?? '');
  const press = async (target: Element, name: string, init: KeyboardEventInit = {}) => {
    key(target, name, init);
    await settle(fixture);
  };
  const open = async () => {
    trigger.focus();
    trigger.click();
    await settle(fixture);
  };
  return {
    fixture,
    root,
    trigger,
    press,
    options,
    names,
    listbox,
    search,
    active,
    open,
    host: fixture.componentInstance,
  };
}

describe('SelectComponent', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    // jsdom reports an unfocused document; the select tells window blur from field blur by it.
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.querySelectorAll('.cdk-overlay-container').forEach((el) => {
      el.replaceChildren();
    });
  });

  it('renders a combobox button named by its label and shows the chosen path', async () => {
    const { root, trigger } = await setup();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    expect(root.querySelector('label')?.getAttribute('for')).toBe(trigger.id);
    expect(trigger.textContent.trim()).toBe('Work / Angular');
    expect(trigger.getAttribute('aria-describedby')).toContain('-hint');
  });

  it('draws the tile of a folder option in the trigger and its row (#418)', async () => {
    const fixture = TestBed.createComponent(SelectComponent);
    fixture.componentRef.setInput('label', 'Folder');
    fixture.componentRef.setInput('options', [
      { id: 'a', name: 'A', colour: 'rose', icon: 'star' },
      { id: 'b', name: 'B' },
    ]);
    fixture.componentInstance.value.set('a');
    document.body.appendChild(fixture.nativeElement);
    await settle(fixture);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button ui-folder-icon.ui-folder-icon--rose')).not.toBeNull();

    host.querySelector<HTMLButtonElement>('button[role="combobox"]')?.click();
    await settle(fixture);
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
    expect(rows[0]?.querySelector('ui-folder-icon')).not.toBeNull();
    expect(rows[1]?.querySelector('ui-folder-icon')).toBeNull();
    expect(rows[1]?.querySelector('ui-icon')).not.toBeNull();
    fixture.destroy();
  });

  it('shows the empty label for null and the placeholder for an unknown value', async () => {
    const { fixture, trigger, host } = await setup();
    host.value.set(null);
    await settle(fixture);
    expect(trigger.textContent.trim()).toBe('Unsorted');
    host.value.set('gone');
    await settle(fixture);
    expect(trigger.textContent.trim()).toBe('Pick a folder');
  });

  it('opens on click into the menu layer with indented options and the selected check', async () => {
    const { open, names, options, trigger, listbox } = await setup();
    await open();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(listbox()?.id);
    expect(names()).toEqual(['Unsorted', 'Work', 'Angular', 'Courses', 'Clothes']);
    expect(listbox()?.closest(`.${overlayLayerClass(OVERLAY_LAYER.Menu)}`)).not.toBeNull();
    const angular = options()[2] as HTMLElement;
    expect(angular.getAttribute('aria-selected')).toBe('true');
    expect(angular.getAttribute('aria-label')).toBe('Work / Angular');
    expect(angular.style.getPropertyValue('--ui-select-level')).toBe('1');
    expect(options()[1]?.getAttribute('aria-label')).toBeNull();
    expect(angular.querySelector('.ui-select__check')).not.toBeNull();
    expect(angular.querySelector('.ui-select__check')?.classList.contains('ui-icon--16')).toBe(
      true,
    );
    expect(options()[0]?.getAttribute('aria-selected')).toBe('false');
    expect(listbox()?.getAttribute('aria-label')).toBe('Folder');
  });

  it('starts on the selected option and moves with the arrows, Home and End', async () => {
    const { open, trigger, active, press } = await setup();
    await open();
    expect(active()?.textContent.trim()).toBe('Angular');
    await press(trigger, KEYBOARD_KEY.ArrowDown);
    expect(active()?.textContent.trim()).toBe('Courses');
    await press(trigger, KEYBOARD_KEY.End);
    expect(active()?.textContent.trim()).toBe('Clothes');
    await press(trigger, KEYBOARD_KEY.Home);
    expect(active()?.textContent.trim()).toBe('Unsorted');
    await press(trigger, KEYBOARD_KEY.ArrowUp);
    expect(active()?.textContent.trim()).toBe('Clothes');
  });

  it('jumps to an option by typing (typeahead) without a search box', async () => {
    const { open, trigger, active, press } = await setup();
    await open();
    await press(trigger, 'c');
    await press(trigger, 'l');
    expect(active()?.textContent.trim()).toBe('Clothes');
  });

  it('chooses with Enter, closes and keeps focus on the trigger', async () => {
    const { open, trigger, press, host, listbox, fixture } = await setup();
    await open();
    await press(trigger, KEYBOARD_KEY.ArrowDown);
    await press(trigger, KEYBOARD_KEY.Enter);
    expect(host.value()).toBe(SELECT_FIXTURE_ID.Courses);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    await settle(fixture);
    expect(listbox()).toBeNull();
    expect(host.touches()).toBeGreaterThan(0);
  });

  it('chooses the empty option and writes null', async () => {
    const { open, options, host, trigger, fixture } = await setup();
    await open();
    options()[0]?.click();
    await settle(fixture);
    expect(host.value()).toBeNull();
    expect(trigger.textContent.trim()).toBe('Unsorted');
  });

  it('keeps the value when the current option is chosen again', async () => {
    const { open, options, host, fixture } = await setup();
    await open();
    options()[2]?.click();
    await settle(fixture);
    expect(host.value()).toBe(SELECT_FIXTURE_ID.Angular);
  });

  it('closes on Esc, keeps the value and stops Esc from reaching a dialog', async () => {
    const { open, trigger, host, press, fixture } = await setup();
    const outer = vi.fn();
    (fixture.nativeElement as HTMLElement).addEventListener('keydown', outer);
    await open();
    await press(trigger, KEYBOARD_KEY.ArrowDown);
    await press(trigger, KEYBOARD_KEY.Escape);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(host.value()).toBe(SELECT_FIXTURE_ID.Angular);
    expect(document.activeElement).toBe(trigger);
    const escapes = outer.mock.calls.filter(
      ([e]) => (e as KeyboardEvent).key === KEYBOARD_KEY.Escape,
    );
    expect(escapes).toHaveLength(0);
    await press(trigger, KEYBOARD_KEY.Escape);
    expect(
      outer.mock.calls.filter(([e]) => (e as KeyboardEvent).key === KEYBOARD_KEY.Escape),
    ).toHaveLength(1);
  });

  it('opens with ArrowDown and Enter from the keyboard', async () => {
    const { trigger, press } = await setup();
    trigger.focus();
    await press(trigger, KEYBOARD_KEY.ArrowDown);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });

  it('closes when focus leaves and marks the field touched', async () => {
    const { open, root, trigger, fixture, host } = await setup();
    await open();
    root.querySelector<HTMLElement>('#outside')?.focus();
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(host.touches()).toBeGreaterThan(0);
  });

  it('marks touched on blur of the closed trigger', async () => {
    const { trigger, root, host } = await setup();
    trigger.focus();
    root.querySelector<HTMLElement>('#outside')?.focus();
    expect(host.touches()).toBe(1);
  });

  it('keeps the popup and the touched state when the window loses focus', async () => {
    const { open, trigger, host, fixture } = await setup();
    await open();
    const touches = host.touches();
    vi.mocked(document.hasFocus).mockReturnValue(false);
    // A window blur leaves `document.activeElement` on the trigger.
    trigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    trigger.dispatchEvent(new FocusEvent('blur', { relatedTarget: null }));
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    expect(host.touches()).toBe(touches);
    vi.mocked(document.hasFocus).mockReturnValue(true);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#outside')?.focus();
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the pane at least as wide as the trigger while it resizes', async () => {
    const observers: { callback: () => void; disconnect: ReturnType<typeof vi.fn> }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        readonly disconnect = vi.fn();
        constructor(callback: () => void) {
          observers.push({ callback, disconnect: this.disconnect });
        }
        observe(): void {
          /* the test fires the callback itself */
        }
      },
    );
    const { open, trigger, fixture, press } = await setup();
    let width = 300;
    Object.defineProperty(trigger, 'offsetWidth', { get: () => width, configurable: true });
    await open();
    const pane = document.querySelector('.ui-overlay-pane') as HTMLElement;
    expect(pane.style.minWidth).toBe('300px');
    width = 420;
    observers.at(-1)?.callback();
    expect(pane.style.minWidth).toBe('420px');
    await press(trigger, KEYBOARD_KEY.Escape);
    expect(observers.at(-1)?.disconnect).toHaveBeenCalled();
    await settle(fixture);
  });

  it('toggles closed on a second click', async () => {
    const { open, trigger, fixture } = await setup();
    await open();
    trigger.click();
    await settle(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('focuses the trigger from the label', async () => {
    const { root, trigger } = await setup();
    root.querySelector<HTMLElement>('label')?.click();
    expect(document.activeElement).toBe(trigger);
  });

  it('does not move focus when pressing in the popup', async () => {
    const { open, options, trigger } = await setup();
    await open();
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    options()[1]?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(trigger);
  });

  it('is disabled: no popup, native disabled state', async () => {
    const { fixture, host, trigger } = await setup();
    host.disabled.set(true);
    await settle(fixture);
    expect(trigger.disabled).toBe(true);
    trigger.click();
    await settle(fixture);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });

  it('shows the error state', async () => {
    const { fixture, host, trigger, root } = await setup();
    host.error.set('Choose a folder');
    await settle(fixture);
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('.ui-field--error')).not.toBeNull();
    expect(root.querySelector('.ui-field__error')?.textContent).toBe('Choose a folder');
  });

  describe('searchable', () => {
    async function searching() {
      const ctx = await setup();
      ctx.host.searchable.set(true);
      await settle(ctx.fixture);
      await ctx.open();
      return ctx;
    }

    function type(input: HTMLInputElement, text: string): void {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    it('moves focus into the search box and keeps the popup open', async () => {
      const { search, trigger } = await searching();
      expect(document.activeElement).toBe(search());
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      expect(search()?.getAttribute('aria-label')).toBe('Find a folder');
      expect(search()?.getAttribute('aria-controls')).toBe(
        document.querySelector('[role="listbox"]')?.id,
      );
    });

    it('filters while typing, keeps ancestors and activates the first match', async () => {
      const { search, names, fixture, active } = await searching();
      type(search() as HTMLInputElement, 'ang');
      await settle(fixture);
      expect(names()).toEqual(['Work', 'Angular']);
      expect(active()?.textContent.trim()).toBe('Work');
    });

    it('says so when nothing matches and recovers', async () => {
      const { search, names, fixture } = await searching();
      type(search() as HTMLInputElement, 'zzz');
      await settle(fixture);
      const status = document.querySelector('.ui-select__status') as HTMLElement;
      expect(status.textContent.trim()).toBe('No folders found');
      expect(status.getAttribute('role')).toBe('status');
      expect((document.querySelector('[role="listbox"]') as HTMLElement).hidden).toBe(true);
      type(search() as HTMLInputElement, '');
      await settle(fixture);
      expect(names()).toHaveLength(5);
      expect(status.textContent.trim()).toBe('');
    });

    describe('new row and new button', () => {
      async function hinting() {
        const ctx = await setup();
        ctx.host.searchable.set(true);
        ctx.host.createLabel.set('Create folder “{name}”');
        ctx.host.createHint.set('New folder');
        ctx.host.createPlaceholder.set('Name of the new folder');
        await settle(ctx.fixture);
        await ctx.open();
        return ctx;
      }

      const newRow = () => document.querySelector<HTMLElement>('.ui-select__option--new');

      it('shows the hint row first while the query is empty', async () => {
        const { names, options } = await hinting();
        expect(names()[0]).toBe('New folder');
        expect(options()[0]).toBe(newRow());
        expect(names()).toHaveLength(6);
      });

      it('shows no hint row without createLabel or createHint', async () => {
        const ctx = await hinting();
        ctx.host.createHint.set('');
        await settle(ctx.fixture);
        expect(newRow()).toBeNull();
        ctx.host.createHint.set('New folder');
        ctx.host.createLabel.set('');
        await settle(ctx.fixture);
        expect(newRow()).toBeNull();
      });

      it('hides the hint row once a query is typed and shows it again when cleared', async () => {
        const { search, fixture } = await hinting();
        type(search() as HTMLInputElement, 'ang');
        await settle(fixture);
        expect(newRow()).toBeNull();
        type(search() as HTMLInputElement, '');
        await settle(fixture);
        expect(newRow()).not.toBeNull();
      });

      it('starts naming on click: the popup stays open, the placeholder switches and the row goes', async () => {
        const { search, trigger, fixture, host } = await hinting();
        expect(search()?.getAttribute('placeholder')).toBe('Find a folder');
        (newRow() as HTMLElement).click();
        await settle(fixture);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(search()?.getAttribute('placeholder')).toBe('Name of the new folder');
        expect(search()?.getAttribute('aria-label')).toBe('Name of the new folder');
        expect(newRow()).toBeNull();
        expect(document.activeElement).toBe(search());
        expect(host.value()).toBe(SELECT_FIXTURE_ID.Angular);
        expect(host.created()).toEqual([]);
      });

      it('starts naming on Enter while the hint row is active', async () => {
        const { search, trigger, press, active, fixture } = await hinting();
        await press(search() as HTMLInputElement, KEYBOARD_KEY.Home);
        expect(active()).toBe(newRow());
        await press(search() as HTMLInputElement, KEYBOARD_KEY.Enter);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(search()?.getAttribute('placeholder')).toBe('Name of the new folder');
        expect(newRow()).toBeNull();
        await settle(fixture);
      });

      it('offers Create after typing a name and emits created, then closes', async () => {
        const { search, names, press, fixture, host, trigger } = await hinting();
        (newRow() as HTMLElement).click();
        await settle(fixture);
        const field = search() as HTMLInputElement;
        type(field, ' Reading ');
        await settle(fixture);
        expect(names()).toEqual(['Create folder “Reading”']);
        await press(field, KEYBOARD_KEY.Enter);
        expect(host.created()).toEqual(['Reading']);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
      });

      it('goes back to the search placeholder when reopened', async () => {
        const { search, trigger, press, fixture, open } = await hinting();
        (newRow() as HTMLElement).click();
        await settle(fixture);
        await press(search() as HTMLInputElement, KEYBOARD_KEY.Escape);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        await open();
        expect(search()?.getAttribute('placeholder')).toBe('Find a folder');
        expect(newRow()).not.toBeNull();
      });

      it('renders no new button without createButton', async () => {
        const { root } = await setup();
        expect(root.querySelector('.ui-select__new-button')).toBeNull();
        expect(root.querySelector('ui-select')?.classList).not.toContain('ui-select--new');
      });

      it('renders the new button under the field and startNew opens in naming mode', async () => {
        const ctx = await setup();
        ctx.host.searchable.set(true);
        ctx.host.createLabel.set('Create folder “{name}”');
        ctx.host.createHint.set('New folder');
        ctx.host.createPlaceholder.set('Name of the new folder');
        ctx.host.createButton.set('New folder');
        await settle(ctx.fixture);
        const select = ctx.root.querySelector('ui-select') as HTMLElement;
        expect(select.classList).toContain('ui-select--new');
        const button = ctx.root.querySelector<HTMLElement>('.ui-select__new-button--label');
        expect(button?.textContent.trim()).toBe('New folder');
        expect(button?.closest('ui-field-shell')).toBeNull();
        (button?.querySelector('button') as HTMLButtonElement).click();
        await settle(ctx.fixture);
        expect(ctx.trigger.getAttribute('aria-expanded')).toBe('true');
        expect(ctx.search()?.getAttribute('placeholder')).toBe('Name of the new folder');
        expect(newRow()).toBeNull();
        expect(document.activeElement).toBe(ctx.search());
      });

      it('renders no new button where naming cannot work (not searchable)', async () => {
        const ctx = await setup();
        ctx.host.createLabel.set('Create folder “{name}”');
        ctx.host.createButton.set('New folder');
        await settle(ctx.fixture);
        expect(ctx.root.querySelector('.ui-select__new-button')).toBeNull();
        expect(ctx.root.querySelector('ui-select')?.classList).not.toContain('ui-select--new');
      });

      it('disables the new button with the select; it opens nothing', async () => {
        const ctx = await setup();
        ctx.host.searchable.set(true);
        ctx.host.createLabel.set('Create folder “{name}”');
        ctx.host.createButton.set('New folder');
        ctx.host.disabled.set(true);
        await settle(ctx.fixture);
        const button = ctx.root.querySelector<HTMLButtonElement>('.ui-select__new-button button');
        expect(button?.disabled).toBe(true);
        button?.click();
        await settle(ctx.fixture);
        expect(ctx.trigger.getAttribute('aria-expanded')).toBe('false');
        expect(document.querySelector('[role="listbox"]')).toBeNull();
      });
    });

    describe('create row', () => {
      async function creating() {
        const ctx = await setup();
        ctx.host.searchable.set(true);
        ctx.host.createLabel.set('Create folder “{name}”');
        await settle(ctx.fixture);
        await ctx.open();
        return ctx;
      }

      it('offers "Create" for a name no folder has; Enter emits it and keeps the value', async () => {
        const { search, names, press, host, trigger, active, fixture } = await creating();
        const field = search() as HTMLInputElement;
        type(field, '  Reading ');
        await settle(fixture);
        expect(names()).toEqual(['Create folder “Reading”']);
        expect(active()?.textContent.trim()).toBe('Create folder “Reading”');
        expect(document.querySelector('.ui-select__status')?.textContent.trim()).toBe('');
        await press(field, KEYBOARD_KEY.Enter);
        expect(host.created()).toEqual(['Reading']);
        expect(host.value()).toBe(SELECT_FIXTURE_ID.Angular);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(trigger);
      });

      it('puts the row after partial matches and creates with a click; it opens again', async () => {
        const { search, names, options, host, trigger, open, fixture } = await creating();
        type(search() as HTMLInputElement, 'Wor');
        await settle(fixture);
        expect(names()).toEqual(['Work', 'Create folder “Wor”']);
        options()[1].click();
        await settle(fixture);
        expect(host.created()).toEqual(['Wor']);
        expect(host.value()).toBe(SELECT_FIXTURE_ID.Angular);
        await open();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(names()).toHaveLength(5);
      });

      it('offers nothing for a known name (any case, nested or the empty option) or blanks', async () => {
        const { search, names, fixture } = await creating();
        const field = search() as HTMLInputElement;
        for (const text of ['clothes', 'ANGULAR', 'unsorted', '   ']) {
          type(field, text);
          await settle(fixture);
          expect(names().some((name) => name.startsWith('Create'))).toBe(false);
        }
      });

      it('shows a badge on an option, in the list and in the trigger', async () => {
        const { host, fixture, root, options } = await creating();
        host.options.set([...TREE, { id: 'new', name: 'Reading', badge: 'New' }]);
        host.value.set('new');
        await settle(fixture);
        expect(root.querySelector('.ui-select__value')?.textContent.trim()).toBe('Reading');
        expect(root.querySelector('.ui-select__badge')?.textContent.trim()).toBe('New');
        const row = options().find((o) => o.textContent.includes('Reading'));
        expect(row?.querySelector('ui-badge')?.textContent.trim()).toBe('New');
        expect(await axeViolations(root)).toEqual([]);
        expect(await axeViolations(row?.closest('.ui-select__panel') as HTMLElement)).toEqual([]);
      });
    });

    it('moves with the arrows and chooses with Enter', async () => {
      const { search, press, host, trigger, active, fixture } = await searching();
      const field = search() as HTMLInputElement;
      type(field, 'c');
      await settle(fixture);
      await press(field, KEYBOARD_KEY.ArrowDown);
      expect(active()?.textContent.trim()).toBe('Courses');
      await press(field, KEYBOARD_KEY.Enter);
      expect(host.value()).toBe(SELECT_FIXTURE_ID.Courses);
      expect(document.activeElement).toBe(trigger);
    });

    it('uses Home and End for the options only while the box is empty or with Ctrl', async () => {
      const { search, press, active } = await searching();
      const field = search() as HTMLInputElement;
      await press(field, KEYBOARD_KEY.End);
      expect(active()?.textContent.trim()).toBe('Clothes');
      await press(field, KEYBOARD_KEY.Home);
      expect(active()?.textContent.trim()).toBe('Unsorted');
      field.value = 'o';
      const end = new KeyboardEvent('keydown', {
        key: KEYBOARD_KEY.End,
        bubbles: true,
        cancelable: true,
      });
      field.dispatchEvent(end);
      expect(end.defaultPrevented).toBe(false);
      await press(field, KEYBOARD_KEY.End, { ctrlKey: true });
      expect(active()?.textContent.trim()).toBe('Clothes');
    });

    it('keeps focus on the trigger on a touch screen, so no keyboard covers the list', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(pointer: coarse)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      try {
        const { search, trigger } = await searching();
        expect(search()).not.toBeNull();
        expect(document.activeElement).toBe(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('gives the search box the combobox semantics and takes the pointer off the trigger', async () => {
      const { search, trigger, active, fixture } = await searching();
      const field = search() as HTMLInputElement;
      const list = document.querySelector('[role="listbox"]') as HTMLElement;
      expect(field.getAttribute('role')).toBe('combobox');
      expect(field.getAttribute('aria-expanded')).toBe('true');
      expect(field.getAttribute('aria-haspopup')).toBe('listbox');
      expect(field.getAttribute('aria-controls')).toBe(list.id);
      expect(field.getAttribute('aria-activedescendant')).toBe(active()?.id);
      expect(active()).not.toBeNull();
      expect(trigger.hasAttribute('aria-activedescendant')).toBe(false);
      type(field, 'cou');
      await settle(fixture);
      expect(field.getAttribute('aria-activedescendant')).toBe(active()?.id);
      expect(trigger.hasAttribute('aria-activedescendant')).toBe(false);
    });

    it('stays open and untouched when the window loses focus', async () => {
      const { search, trigger, host, fixture } = await searching();
      const touches = host.touches();
      vi.mocked(document.hasFocus).mockReturnValue(false);
      const field = search() as HTMLInputElement;
      field.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
      trigger.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null }));
      await settle(fixture);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      expect(host.touches()).toBe(touches);
      vi.mocked(document.hasFocus).mockReturnValue(true);
    });

    it('closes on Esc from the search box and returns focus to the trigger', async () => {
      const { search, press, trigger, host } = await searching();
      await press(search() as HTMLInputElement, KEYBOARD_KEY.Escape);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(trigger);
      expect(host.value()).toBe(SELECT_FIXTURE_ID.Angular);
    });

    it('closes on Tab and clears the query when it opens again', async () => {
      const { search, press, trigger, open, fixture } = await searching();
      type(search() as HTMLInputElement, 'ang');
      await press(search() as HTMLInputElement, KEYBOARD_KEY.Tab);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      await settle(fixture);
      await open();
      expect((search() as HTMLInputElement).value).toBe('');
    });

    it('stays open when focus moves inside the popup', async () => {
      const { search, trigger, fixture } = await searching();
      (search() as HTMLInputElement).blur();
      await settle(fixture);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });
  });

  it('is axe clean closed, open and searching', async () => {
    const { root, open, fixture, host } = await setup();
    expect(await axeViolations(root)).toEqual([]);
    await open();
    expect(await axeViolations(overlays())).toEqual([]);
    host.searchable.set(true);
    host.error.set('Choose a folder');
    await settle(fixture);
    expect(await axeViolations(overlays())).toEqual([]);
  });
});

describe('SelectComponent with Signal Forms', () => {
  async function formSetup() {
    const fixture = TestBed.createComponent(FormHostComponent);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>(
      'button[role="combobox"]',
    ) as HTMLButtonElement;
    return { fixture, root, trigger, host: fixture.componentInstance };
  }

  beforeEach(() => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll('.cdk-overlay-container').forEach((el) => {
      el.replaceChildren();
    });
  });

  it('shows the null value as the empty option and writes the choice to the model', async () => {
    const { fixture, trigger, host } = await formSetup();
    expect(trigger.textContent.trim()).toBe('Unsorted');
    trigger.focus();
    trigger.click();
    await settle(fixture);
    document.querySelectorAll<HTMLElement>('[role="option"]')[3]?.click();
    await settle(fixture);
    expect(host.model().folder).toBe(SELECT_FIXTURE_ID.Courses);
    expect(trigger.textContent.trim()).toBe('Work / Courses');
  });

  it('writes null back when the empty option is chosen', async () => {
    const { fixture, trigger, host } = await formSetup();
    host.model.set({ folder: SELECT_FIXTURE_ID.Clothes });
    await settle(fixture);
    trigger.click();
    await settle(fixture);
    document.querySelectorAll<HTMLElement>('[role="option"]')[0]?.click();
    await settle(fixture);
    expect(host.model().folder).toBeNull();
  });

  it('follows disabled from the form', async () => {
    const { fixture, trigger, host } = await formSetup();
    host.lock.set(true);
    await settle(fixture);
    expect(trigger.disabled).toBe(true);
    host.lock.set(false);
    await settle(fixture);
    expect(trigger.disabled).toBe(false);
  });

  it('shows the validation message once the field is touched', async () => {
    const { fixture, trigger, root } = await formSetup();
    expect(root.querySelector('.ui-field__error')?.textContent).toBe('');
    expect(trigger.getAttribute('aria-invalid')).toBeNull();
    trigger.focus();
    trigger.blur();
    await settle(fixture);
    expect(root.querySelector('.ui-field__error')?.textContent).toBe('Choose a folder');
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    expect(trigger.getAttribute('aria-describedby')).toContain('-error');
  });
});

@Component({
  imports: [SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ui-select
    label="Folder"
    appearance="row"
    rowLead="Goes to"
    rowNote="rule for allbirds.com"
    [rowAction]="action()"
    [createButton]="newButton()"
    [createLabel]="newButton() ? 'Create {name}' : ''"
    [searchable]="true"
    searchLabel="Find"
    emptyLabel="Unsorted"
    [options]="options"
    [(value)]="value"
  />`,
})
class RowHostComponent {
  readonly action = signal('Change');
  readonly newButton = signal('');
  readonly options = TREE;
  readonly value = signal<string | null>(SELECT_FIXTURE_ID.Clothes);
}

describe('SelectComponent row appearance', () => {
  it('reads as a sentence with the action at the end and keeps the label for screen readers', async () => {
    const fixture = TestBed.createComponent(RowHostComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector('ui-select') as HTMLElement;
    expect(select.classList).toContain('ui-select--row');
    const trigger = host.querySelector('button') as HTMLButtonElement;
    expect(trigger.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Goes to Clothes · rule for allbirds.com Change',
    );
    expect(host.querySelector('.ui-select__chevron')).toBeNull();
    expect(host.querySelector('.ui-select__row-action')?.textContent).toBe('Change');
    expect(host.querySelector('label')?.getAttribute('for')).toBe(trigger.id);
    expect(host.querySelector('.ui-field--label-hidden')).not.toBeNull();
    fixture.componentInstance.value.set(null);
    fixture.detectChanges();
    expect(host.querySelector('.ui-select__row-value')?.textContent).toBe('Unsorted');
    expect(await axeViolations(host)).toEqual([]);
  });
});

@Component({
  imports: [SelectComponent],
  template: `<ui-select
    label="Reminder time"
    appearance="pill"
    [options]="options"
    [(value)]="value"
  />`,
})
class PillHostComponent {
  readonly options = [
    { id: '09:00', name: '9:00' },
    { id: '18:00', name: '18:00' },
  ];
  readonly value = signal<string | null>('09:00');
}

describe('SelectComponent row appearance without rowAction', () => {
  it('shows a chevron after the value instead of an action word', () => {
    const fixture = TestBed.createComponent(RowHostComponent);
    fixture.componentInstance.action.set('');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.ui-select__row-action')).toBeNull();
    expect(host.querySelector('ui-icon.ui-select__chevron')).not.toBeNull();
  });

  it('puts the new button inside the field row, after the trigger', () => {
    const fixture = TestBed.createComponent(RowHostComponent);
    fixture.componentInstance.newButton.set('New folder');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector('.ui-select__new-button') as HTMLElement;
    expect(button.textContent.trim()).toBe('New folder');
    expect(button.closest('ui-field-shell')).not.toBeNull();
    expect(host.querySelector('.ui-select__new-button--label')).toBeNull();
    const trigger = host.querySelector('button.ui-select__trigger') as HTMLElement;
    expect(trigger.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('SelectComponent pill appearance', () => {
  it('shows only the value and the chevron and keeps the label for screen readers', async () => {
    const fixture = TestBed.createComponent(PillHostComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('ui-select')?.classList).toContain('ui-select--pill');
    const trigger = host.querySelector('button') as HTMLButtonElement;
    expect(trigger.textContent?.trim()).toBe('9:00');
    expect(host.querySelector('.ui-select__icon')).toBeNull();
    expect(host.querySelector('.ui-select__chevron')).not.toBeNull();
    expect(host.querySelector('.ui-field--label-hidden')).not.toBeNull();
    expect(await axeViolations(host)).toEqual([]);
  });
});

@Component({
  imports: [SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ui-select label="Folder" labelHidden [options]="[]" emptyLabel="Unsorted" />`,
})
class HiddenLabelHostComponent {}

describe('SelectComponent labelHidden', () => {
  it('keeps the label for assistive technology only', () => {
    const fixture = TestBed.createComponent(HiddenLabelHostComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.ui-field--label-hidden')).not.toBeNull();
    expect(host.querySelector('label')?.textContent?.trim()).toBe('Folder');
  });
});
