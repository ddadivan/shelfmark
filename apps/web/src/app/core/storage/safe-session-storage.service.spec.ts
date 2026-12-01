import { TestBed } from '@angular/core/testing';
import { SafeSessionStorage } from './safe-session-storage.service';

describe('SafeSessionStorage', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('stores, reads and removes a string in sessionStorage, not localStorage', () => {
    const storage = TestBed.inject(SafeSessionStorage);
    expect(storage.getString('k')).toBeNull();
    expect(storage.set('k', 'v')).toBe(true);
    expect(storage.getString('k')).toBe('v');
    expect(sessionStorage.getItem('k')).toBe('v');
    expect(localStorage.getItem('k')).toBeNull();
    storage.remove('k');
    expect(storage.getString('k')).toBeNull();
  });

  it('gives the fallback instead of throwing when storage is blocked or full', () => {
    const storage = TestBed.inject(SafeSessionStorage);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(storage.getString('k')).toBeNull();
    expect(storage.set('k', 'v')).toBe(false);
    expect(() => storage.remove('k')).not.toThrow();
  });
});
