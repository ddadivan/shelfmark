import { firstName } from './first-name';

describe('firstName', () => {
  it('is the first word of a display name', () => {
    expect(firstName('Sam Rivers')).toBe('Sam');
    expect(firstName('  Ada   Lovelace King ')).toBe('Ada');
    expect(firstName('Madonna')).toBe('Madonna');
  });

  it('is empty without a name', () => {
    expect(firstName('')).toBe('');
    expect(firstName('   ')).toBe('');
    expect(firstName(null)).toBe('');
    expect(firstName(undefined)).toBe('');
  });
});
