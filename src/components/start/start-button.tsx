"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { startSession, type StartState } from "@/app/actions/sessions";

const NOT_BUSY: StartState = { busy: false };

/**
 * [Start a collage] (spec M82, M83): the server creates the session and opens `/s/<sessionId>`;
 * over the cap or with the disk low, "The site is busy. Try again later." under the button.
 */
export function StartButton() {
  const t = useTranslations("Start");
  const [state, action, pending] = useActionState(startSession, NOT_BUSY);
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
