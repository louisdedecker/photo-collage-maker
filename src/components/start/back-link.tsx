"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * "← Back" on the legal page: back to the page the user came from inside the app (their collage, the
 * start page), so a session's address is never lost; to the start page when the legal page was the
 * first page loaded in this tab (opened directly, reloaded), where going back could leave the site.
 */
export function BackLink({ label }: { label: string }) {
  const router = useRouter();
  return (
    <Link
      href="/"
      className="self-start text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      onClick={(event) => {
        if (!cameFromApp()) return;
        event.preventDefault();
        router.back();
      }}
    >
      ← {label}
    </Link>
  );
}

/** True when this tab loaded another page of the app first and reached this one by a client navigation. */
function cameFromApp(): boolean {
  const [entry] = performance.getEntriesByType("navigation");
  return entry !== undefined && new URL(entry.name).pathname !== window.location.pathname;
}
