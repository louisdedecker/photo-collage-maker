"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { startSession, type StartState } from "@/app/actions/sessions";
import { trackOnRedirect } from "@/lib/analytics/redirect";

const NOT_BUSY: StartState = { busy: false };

/** Starts the session; its redirect to the new address means it was created (analytics, M100). */
async function start(previous: StartState): Promise<StartState> {
  try {
    return await startSession(previous);
  } catch (error) {
    trackOnRedirect(error, "session-created");
    throw error;
  }
}

/**
 * [Start a collage] (spec M82, M83): the server creates the session and opens `/s/<sessionId>`;
 * over the cap or with the disk low, "The site is busy. Try again later." under the button.
 */
export function StartButton() {
  const t = useTranslations("Start");
  const [state, action, pending] = useActionState(start, NOT_BUSY);
  return (
    <form action={action} className="flex flex-col items-center gap-3">
      <Button type="submit" size="lg" className="px-4" disabled={pending}>
        {t("start")}
      </Button>
      <p role="status" className="min-h-5 text-sm text-destructive">
        {state.busy && !pending ? t("busy") : null}
      </p>
    </form>
  );
}
