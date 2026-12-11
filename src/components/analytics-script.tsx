import { BEFORE_SEND, BEFORE_SEND_SOURCE, type UmamiScript } from "@/lib/analytics";

/**
 * The Umami tracker (spec M99), as Umami's own snippet, after the inline script that defines its
 * before-send hook (M100: session pages sent as `/s/[session]`), so every send goes through it.
 * Nothing when `script` is null (local mode, or Umami not set). Rendered by the root layout inside
 * its Suspense part, so the settings are read per request, not at build.
 */
export function AnalyticsScript({ script }: { script: UmamiScript | null }) {
  if (!script) return null;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: BEFORE_SEND_SOURCE }} />
      <script defer src={script.src} data-website-id={script.websiteId} data-before-send={BEFORE_SEND} />
    </>
  );
}
