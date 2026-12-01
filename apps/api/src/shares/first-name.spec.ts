import { firstName } from './first-name';

describe('firstName', () => {
  it('keeps only the first word', () => {
    expect(firstName('Ada Lovelace')).toBe('Ada');
    expect(firstName('  Grace   Brewster Hopper ')).toBe('Grace');
    expect(firstName('Dmytro')).toBe('Dmytro');
  });

  it('is empty for an empty or blank name', () => {
    expect(firstName('')).toBe('');
    expect(firstName('   ')).toBe('');
  });

  it('never publishes a display name that is an email address', () => {
    expect(firstName('me@example.com')).toBe('');
    expect(firstName('me@example.com Lovelace')).toBe('');
  });

  it('cuts a very long word at 50 characters without splitting a surrogate pair', () => {
    expect(firstName('x'.repeat(80))).toHaveLength(50);
    expect([...firstName('😀'.repeat(60))]).toHaveLength(50);
  });

  it('strips control, zero width and bidi override characters', () => {
    expect(firstName('Ad\u202Ea')).toBe('Ada');
    expect(firstName('\u200BDmy\u200Dtro')).toBe('Dmytro');
    expect(firstName('Ada\u0000')).toBe('Ada');
    expect(firstName('\u202E\u200B')).toBe('');
  });

  it('never publishes a link or a host-like word', () => {
    expect(firstName('https://evil.example')).toBe('');
    expect(firstName('www.evil.example Smith')).toBe('');
    expect(firstName('evil.example')).toBe('');
    expect(firstName('click:\u200B//x')).toBe('');
    expect(firstName('(www.x)')).toBe('');
  });

  it('keeps names with dots that are not hosts', () => {
    expect(firstName('J.R.R. Tolkien')).toBe('J.R.R.');
    expect(firstName('Zoë-Ann')).toBe('Zoë-Ann');
  });
});
