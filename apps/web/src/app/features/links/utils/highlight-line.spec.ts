import { highlightLine } from './highlight-line';

const label = (count: number, text: string): string => `${count}|${text}`;

describe('highlightLine', () => {
  it('is null without highlights', () => {
    expect(highlightLine(null, true, label)).toBeNull();
    expect(highlightLine(undefined, true, label)).toBeNull();
    expect(highlightLine({ count: 0, first: null }, true, label)).toBeNull();
  });

  it('is null while the card field is off', () => {
    expect(highlightLine({ count: 2, first: 'A passage' }, false, label)).toBeNull();
  });

  it('carries the first passage, the count and the label', () => {
    expect(highlightLine({ count: 3, first: 'A passage' }, true, label)).toEqual({
      text: 'A passage',
      count: 3,
      label: '3|A passage',
    });
  });

  it('keeps the count when the first passage is missing', () => {
    expect(highlightLine({ count: 1, first: null }, true, label)?.text).toBe('');
  });
});
