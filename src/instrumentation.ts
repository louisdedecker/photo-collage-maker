/**
 * Runs once when the server starts. Hosted mode: hides session IDs in everything the server logs
 * (spec M101), then (M87) deletes the expired sessions' folders now (sessions that expired while the
 * server was down), then every 15 minutes. No cron job.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { config } = await import("@/lib/config");
  if (config.appMode !== "hosted_single_session") return;
  const [{ guardConsole }, { startCleanup, sweepExpiredSessions }, { storage }] = await Promise.all([
    import("@/lib/sessions/logs"),
    import("@/lib/sessions/cleanup"),
    import("@/lib/storage"),
  ]);
  guardConsole(console);
  // One timer per process, even when `register` runs again (dev reloads).
  const started = Symbol.for("photo-collage.session-cleanup");
  const global = globalThis as typeof globalThis & { [started]?: boolean };
  if (global[started]) return;
  global[started] = true;
  await startCleanup(() => sweepExpiredSessions(storage, { sessionHours: config.sessionHours }));
}
