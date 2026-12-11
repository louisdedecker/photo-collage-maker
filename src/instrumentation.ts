/**
 * Runs once when the server starts. Hosted mode (spec M87): deletes the expired sessions' folders
 * now (sessions that expired while the server was down), then every 15 minutes. No cron job.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { config } = await import("@/lib/config");
  if (config.appMode !== "hosted_single_session") return;
  const [{ startCleanup, sweepExpiredSessions }, { storage }] = await Promise.all([
    import("@/lib/sessions/cleanup"),
    import("@/lib/storage"),
  ]);
  // One timer per process, even when `register` runs again (dev reloads).
  const started = Symbol.for("photo-collage.session-cleanup");
  const global = globalThis as typeof globalThis & { [started]?: boolean };
  if (global[started]) return;
  global[started] = true;
  await startCleanup(() => sweepExpiredSessions(storage, { sessionHours: config.sessionHours }));
}
