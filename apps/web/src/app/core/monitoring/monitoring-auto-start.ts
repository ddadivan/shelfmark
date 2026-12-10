/**
 * Whether the app starts monitoring by itself (reads the config from the API at browser idle).
 * The development build replaces this file with `monitoring-auto-start.dev.ts`.
 */
export function monitoringAutoStart(): boolean {
  return true;
}
