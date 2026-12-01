import type { AuthProvider } from '@shelfmark/contracts';

export interface SignInAsOptions {
  email: string;
  name: string;
  /** Default: GitHub. */
  provider?: AuthProvider;
  /** Whether the provider reports the email as verified. Default: true. */
  emailVerified?: boolean;
  /**
   * Leave the account as a new one is in production: AI on (ADR 0063 section 7). Default: false, the
   * account gets an `ai_settings` row with AI off, so the specs that test other features keep running
   * without AI jobs; the specs of the AI default and of AI itself opt in or turn AI on themselves.
   */
  aiOn?: boolean;
}
