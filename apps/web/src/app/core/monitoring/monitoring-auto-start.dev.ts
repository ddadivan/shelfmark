/**
 * Development binding of `monitoringAutoStart` (replaces `monitoring-auto-start.ts`): off.
 * `npm start` runs the web app with mock APIs and no API server, so reading the monitoring config
 * would only end in a 502 from the dev proxy, and a local run has no DSN anyway. Errors are still
 * logged to the console by `MonitoringErrorHandler`.
 */
export function monitoringAutoStart(): boolean {
  return false;
}
