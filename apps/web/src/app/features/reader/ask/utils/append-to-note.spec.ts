import { appendToNote } from './append-to-note';

describe('appendToNote', () => {
  it('adds the answer after a blank line and never changes the note', () => {
    expect(appendToNote('My note', 'The answer.')).toBe('My note\n\nThe answer.');
    expect(appendToNote('My note\n\n', ' The answer. ')).toBe('My note\n\nThe answer.');
  });

  it('turns an empty note into the answer', () => {
    expect(appendToNote(null, 'The answer.')).toBe('The answer.');
    expect(appendToNote('  ', 'The answer.')).toBe('The answer.');
  });
});
