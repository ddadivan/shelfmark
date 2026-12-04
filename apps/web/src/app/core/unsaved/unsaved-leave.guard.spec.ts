import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { unsavedLeaveGuard } from './unsaved-leave.guard';

describe('unsavedLeaveGuard', () => {
  it('answers what the page answers', async () => {
    const route = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;
    const stay = { canLeave: vi.fn(async () => false) };
    const go = { canLeave: vi.fn(async () => true) };
    expect(await unsavedLeaveGuard(stay, route, state, state)).toBe(false);
    expect(await unsavedLeaveGuard(go, route, state, state)).toBe(true);
  });
});
