import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SessionScope } from '../../../core/auth/session-scope.service';
import { STORAGE_KEY } from '../../../core/storage/models/storage-key.const';
import { AiSettingsStore } from './ai-settings.store';
import { TidyCountStore } from './tidy-count.store';
import { TidyEntryCache } from './tidy-entry-cache.service';

describe('TidyEntryCache', () => {
  const isOn = signal(true);
  const total = signal(0);
  const known = signal(false);
  const failed = signal(false);
  const loaded = signal(true);

  function setup(stored: string | null): TidyEntryCache {
    TestBed.resetTestingModule();
    if (stored === null) {
      localStorage.removeItem(STORAGE_KEY.TidyEntry);
    } else {
      localStorage.setItem(STORAGE_KEY.TidyEntry, stored);
    }
    isOn.set(true);
    total.set(0);
    known.set(false);
    failed.set(false);
    loaded.set(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: AiSettingsStore, useValue: { isOn, loaded } },
        { provide: TidyCountStore, useValue: { total, known, failed } },
      ],
    });
    const cache = TestBed.inject(TidyEntryCache);
    TestBed.tick();
    return cache;
  }

  afterAll(() => localStorage.removeItem(STORAGE_KEY.TidyEntry));

  it('holds the slot only when the button showed last time and the answer is out', () => {
    expect(setup('1').reserve()).toBe(true);
    expect(setup('0').reserve()).toBe(false);
    expect(setup(null).reserve()).toBe(false);
    const cache = setup('1');
    known.set(true);
    expect(cache.reserve()).toBe(false);
  });

  it('writes nothing before the answer and then keeps whether the button shows', () => {
    setup('1');
    expect(localStorage.getItem(STORAGE_KEY.TidyEntry)).toBe('1');
    known.set(true);
    total.set(3);
    TestBed.tick();
    expect(localStorage.getItem(STORAGE_KEY.TidyEntry)).toBe('1');
    total.set(0);
    TestBed.tick();
    expect(localStorage.getItem(STORAGE_KEY.TidyEntry)).toBe('0');
    total.set(4);
    isOn.set(false);
    TestBed.tick();
    expect(localStorage.getItem(STORAGE_KEY.TidyEntry)).toBe('0');
  });

  it('drops the slot when the answer failed, so no bar shimmers for ever', () => {
    const cache = setup('1');
    expect(cache.reserve()).toBe(true);
    failed.set(true);
    expect(cache.reserve()).toBe(false);
  });

  it('keeps "off" as soon as the settings say AI is off, without the count or Unsorted', () => {
    setup('1');
    isOn.set(false);
    TestBed.tick();
    expect(localStorage.getItem(STORAGE_KEY.TidyEntry)).toBe('0');
    loaded.set(false);
    localStorage.setItem(STORAGE_KEY.TidyEntry, '1');
    TestBed.tick();
    loaded.set(true);
    isOn.set(true);
    TestBed.tick();
    expect(localStorage.getItem(STORAGE_KEY.TidyEntry)).toBe('1');
  });

  it('forgets what it knew when the session ends', () => {
    const cache = setup('1');
    TestBed.inject(SessionScope).end();
    expect(cache.reserve()).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY.TidyEntry)).toBeNull();
  });
});
