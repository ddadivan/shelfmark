import { Service } from '@angular/core';

/**
 * MOCK (Shelf): the API's one-question-at-a-time lease (`AskUsageService.takeLease`) shared by the
 * article Ask and the Digest draft, so one blocks the other like they do on the server.
 */
@Service()
export class MockAskLease {
  private held = false;

  /** Takes the lease; answers the function that gives it back, or `null` while it is held. */
  take(): (() => void) | null {
    if (this.held) {
      return null;
    }
    this.held = true;
    let released = false;
    return () => {
      if (!released) {
        released = true;
        this.held = false;
      }
    };
  }
}
