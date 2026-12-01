import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../../testing/axe';
import { CardComponent } from '../card/card.component';
import { ListItemComponent } from '../list-item/list-item.component';
import { HighlightLineComponent } from './highlight-line.component';
import { HIGHLIGHT_LINE_SIZE } from './models/highlight-line-size.const';
import type { HighlightLineSize } from './models/highlight-line-size.type';

@Component({
  imports: [HighlightLineComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ui-highlight-line
    [text]="text()"
    [count]="count()"
    [label]="label()"
    [size]="size()"
  />`,
})
class HostComponent {
  readonly text = signal('The address still works, but the page now says something else');
  readonly count = signal(1);
  readonly label = signal('1 highlight. First: The address still works');
  readonly size = signal<HighlightLineSize>(HIGHLIGHT_LINE_SIZE.Card);
}

@Component({
  imports: [CardComponent, ListItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-card [highlight]="highlight()" [highlightCount]="3" highlightLabel="3 highlights">
      <span slot="title">Title</span>
    </ui-card>
    <ui-list-item [highlight]="highlight()" [highlightCount]="3" highlightLabel="3 highlights">
      <span slot="title">Title</span>
    </ui-list-item>
    <ui-list-item headline [highlightCount]="count()" highlightLabel="highlights">
      <span slot="title">Headline</span>
    </ui-list-item>
  `,
})
class SurfacesComponent {
  readonly highlight = signal<string | null>('First passage');
  readonly count = signal(1);
}

describe('HighlightLineComponent', () => {
  function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return fixture;
  }
  const query = (root: HTMLElement, selector: string) => root.querySelector(selector);

  it('shows the marker and the text, no count for one highlight', () => {
    const el: HTMLElement = setup().nativeElement;
    expect(query(el, 'ui-icon')).not.toBeNull();
    expect(query(el, '.ui-highlight-line__text')?.textContent).toContain('The address still works');
    expect(query(el, '.ui-highlight-line__count')).toBeNull();
  });

  it('shows the count from two highlights', () => {
    const fixture = setup();
    fixture.componentInstance.count.set(2);
    fixture.detectChanges();
    expect(query(fixture.nativeElement, '.ui-highlight-line__count')?.textContent).toBe('2');
  });

  it('keeps the visible parts out of the accessibility tree and names the line once', () => {
    const el: HTMLElement = setup().nativeElement;
    expect(query(el, '.ui-highlight-line__text')?.getAttribute('aria-hidden')).toBe('true');
    expect(query(el, '.ui-highlight-line__label')?.textContent).toBe(
      '1 highlight. First: The address still works',
    );
  });

  it('leaves the label out when there is none', () => {
    const fixture = setup();
    fixture.componentInstance.label.set('');
    fixture.detectChanges();
    expect(query(fixture.nativeElement, '.ui-highlight-line__label')).toBeNull();
  });

  it('shows only the marker and the count in the count size', () => {
    const fixture = setup();
    fixture.componentInstance.size.set(HIGHLIGHT_LINE_SIZE.Count);
    fixture.componentInstance.count.set(3);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(query(el, '.ui-highlight-line__text')).toBeNull();
    expect(query(el, '.ui-highlight-line__count')?.textContent).toBe('3');
    expect(query(el, '.ui-highlight-line--count')).not.toBeNull();
  });

  it('renders text as text, never as elements', () => {
    const fixture = setup();
    fixture.componentInstance.text.set('<img src=x> text');
    fixture.detectChanges();
    expect(query(fixture.nativeElement, 'img')).toBeNull();
  });

  it('has no axe violations', async () => {
    expect(await axeViolations(setup().nativeElement)).toEqual([]);
  });
});

describe('highlight line in ui-card and ui-list-item', () => {
  function setup() {
    const fixture = TestBed.createComponent(SurfacesComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('draws the line in the card and the row', () => {
    const el: HTMLElement = setup().nativeElement;
    expect(el.querySelector('ui-card ui-highlight-line .ui-highlight-line__text')).not.toBeNull();
    expect(
      el.querySelector('ui-list-item ui-highlight-line.ui-highlight-line--row'),
    ).not.toBeNull();
  });

  it('draws nothing without a highlight', () => {
    const fixture = setup();
    fixture.componentInstance.highlight.set(null);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('ui-card ui-highlight-line')).toBeNull();
    expect(el.querySelectorAll('ui-highlight-line.ui-highlight-line--row')).toHaveLength(0);
  });

  it('shows the marker and count of a headline row, and nothing without a count', () => {
    const fixture = setup();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('ui-highlight-line.ui-highlight-line--count')).not.toBeNull();
    fixture.componentInstance.count.set(0);
    fixture.detectChanges();
    expect(el.querySelector('ui-highlight-line.ui-highlight-line--count')).toBeNull();
  });

  it('has no axe violations', async () => {
    expect(await axeViolations(setup().nativeElement)).toEqual([]);
  });
});
