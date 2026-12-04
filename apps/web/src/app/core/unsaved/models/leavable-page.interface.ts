/** A routed page that may hold unsaved input: answers whether a navigation may leave it. */
export interface LeavablePage {
  canLeave(): Promise<boolean>;
}
