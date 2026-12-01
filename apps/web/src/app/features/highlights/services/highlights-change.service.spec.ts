import { TestBed } from '@angular/core/testing';
import { HighlightsChange } from './highlights-change.service';

describe('HighlightsChange', () => {
  it('ticks on every change and keeps the last summary it was told', () => {
    const change = TestBed.inject(HighlightsChange);
    expect(change.serial()).toBe(0);
    expect(change.last()).toBeNull();
    change.changed({ linkId: 'l1', count: 2, first: 'A' });
    change.changed();
    expect(change.serial()).toBe(2);
    expect(change.last()).toEqual({ linkId: 'l1', count: 2, first: 'A' });
  });

  it('hands out a new object for the same summary, so a repeat is seen', () => {
    const change = TestBed.inject(HighlightsChange);
    change.changed({ linkId: 'l1', count: 1, first: 'A' });
    const first = change.last();
    change.changed({ linkId: 'l1', count: 1, first: 'A' });
    expect(change.last()).not.toBe(first);
  });
});
