import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import { ButtonComponent } from '../button/button.component';
import { HighlightCardComponent } from './highlight-card.component';
import { HIGHLIGHT_CARD_VARIANT } from './models/highlight-card-variant.const';
import type { HighlightCardVariant } from './models/highlight-card-variant.type';

@Component({
  imports: [HighlightCardComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-highlight-card
      [text]="text()"
      [note]="note()"
      noteLabel="Note"
      meta="Paragraph 5 · Nov 30"
      [from]="from()"
      [addNoteLabel]="addNoteLabel()"
      [quoteLabel]="quoteLabel()"
      [active]="active()"
      [variant]="variant()"
      (selected)="selected.update((n) => n + 1)"
      (addNote)="added.update((n) => n + 1)"
    >
      <ui-button
        slot="actions"
        variant="ghost"
        size="sm"
        iconOnly
        iconLeft="more"
        ariaLabel="Actions"
      />
      <span class="below">Open at this place</span>
    </ui-highlight-card>
  `,
})
class HostComponent {
  readonly text = signal('The address still works, but the page now says something else');
  readonly note = signal<string | null>('This is what happened to my old Figma tutorials.');
  readonly from = signal<string | null>(null);
  readonly addNoteLabel = signal('Add note');
  readonly quoteLabel = signal('');
  readonly active = signal(false);
  readonly variant = signal<HighlightCardVariant>(HIGHLIGHT_CARD_VARIANT.Item);
  readonly selected = signal(0);
  readonly added = signal(0);
}

describe('HighlightCardComponent', () => {
  function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const q = (selector: string) => el.querySelector<HTMLElement>(selector);
    return { fixture, el, q, host: fixture.componentInstance };
  }

  it('shows the passage on the mark, the note, the meta line and the projected content', () => {
    const { q } = setup();
    expect(q('mark')?.textContent).toBe(
      'The address still works, but the page now says something else',
    );
    expect(q('.ui-highlight-card__note-text')?.textContent).toContain('old Figma tutorials');
    expect(q('.ui-highlight-card__note-label')?.textContent).toBe('Note');
    expect(q('.ui-highlight-card__meta')?.textContent).toBe('Paragraph 5 · Nov 30');
    expect(q('.ui-highlight-card__actions button')).not.toBeNull();
    expect(q('.below')).not.toBeNull();
  });

  it('offers "Add note" only without a note, and emits addNote', () => {
    const { fixture, q, host } = setup();
    expect(q('.ui-highlight-card__add')).toBeNull();
    host.note.set(null);
    fixture.detectChanges();
    const add = q('.ui-highlight-card__add');
    expect(add?.textContent).toContain('Add note');
    add?.click();
    expect(host.added()).toBe(1);
  });

  it('is read-only with a "from" label: no Add note', () => {
    const { fixture, q, host } = setup();
    host.note.set(null);
    host.from.set('from Sam');
    fixture.detectChanges();
    expect(q('.ui-highlight-card__from')?.textContent).toBe('from Sam');
    expect(q('.ui-highlight-card__add')).toBeNull();
  });

  it('makes the passage a named button only with quoteLabel', () => {
    const { fixture, q, host } = setup();
    expect(q('.ui-highlight-card__quote-button')).toBeNull();
    host.quoteLabel.set('Show in the article: The address still works');
    fixture.detectChanges();
    const button = q('.ui-highlight-card__quote-button');
    expect(button?.getAttribute('aria-label')).toBe('Show in the article: The address still works');
    button?.click();
    expect(host.selected()).toBe(1);
  });

  it('marks the active entry', () => {
    const { fixture, el, host } = setup();
    host.active.set(true);
    fixture.detectChanges();
    const card = el.querySelector('ui-highlight-card');
    expect(card?.classList.contains('ui-highlight-card--active')).toBe(true);
    expect(card?.getAttribute('aria-current')).toBe('true');
  });

  it.each(Object.values(HIGHLIGHT_CARD_VARIANT))('takes the %s variant class', (variant) => {
    const { fixture, el, host } = setup();
    host.variant.set(variant);
    fixture.detectChanges();
    expect(el.querySelector(`.ui-highlight-card--${variant}`)).not.toBeNull();
  });

  it('renders text as text, never as elements', () => {
    const { fixture, el, host } = setup();
    host.text.set('<img src=x> passage');
    host.note.set('<b>note</b>');
    fixture.detectChanges();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('b')).toBeNull();
  });

  it.each(Object.values(HIGHLIGHT_CARD_VARIANT))('has no axe violations (%s)', async (variant) => {
    const { fixture, el, host } = setup();
    host.variant.set(variant);
    host.quoteLabel.set('Show in the article');
    fixture.detectChanges();
    expect(await axeViolations(el)).toEqual([]);
  });
});
