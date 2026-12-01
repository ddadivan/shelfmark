import { sharedSaveKey } from './shared-save-key';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('sharedSaveKey', () => {
  it('is a stable, well formed UUID per user and address', () => {
    const key = sharedSaveKey('u1', 'https://a.test/x');
    expect(key).toMatch(UUID);
    expect(sharedSaveKey('u1', 'https://a.test/x')).toBe(key);
  });

  it('differs by user, address and salt', () => {
    const key = sharedSaveKey('u1', 'https://a.test/x');
    expect(sharedSaveKey('u2', 'https://a.test/x')).not.toBe(key);
    expect(sharedSaveKey('u1', 'https://a.test/y')).not.toBe(key);
    expect(sharedSaveKey('u1', 'https://a.test/x', 'trashed-id')).not.toBe(key);
  });
});
