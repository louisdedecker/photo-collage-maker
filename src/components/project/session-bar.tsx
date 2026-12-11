"use client";

import { useEffect, useState, useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteSessionNow } from "@/app/actions/sessions";
import { trackOnRedirect } from "@/lib/analytics/redirect";
import { timeLeft } from "@/lib/sessions/countdown";
import { cn } from "@/lib/utils";
import { actionFailed } from "./failures";
import { useProjectStore, useProjectStoreApi } from "./project-store-provider";

/** When the session is gone (ms), and when the server rendered the page, so the first render matches it. */
export type SessionTimes = { expiresAt: number; renderedAt: number };

/**
 * Hosted mode, in the top bar where the local mode has "← Projects" and the name (spec M88, M89,
 * M93): the time left, [Delete now], and the refresh that shows the gone page once the session
 * is gone (M86, M90).
 */
export function SessionBar({ times }: { times: SessionTimes }) {
  return (
    <>
      <TimeLeft times={times} />
      <DeleteNowButton />
      <GoneOnFailure />
    </>
  );
}

/**
 * "Deleted in 3 h 20 min" (M88), rounded down to the minute and updated while the page is open;
 * amber in the last 30 minutes, with "Export your collage before it's deleted."
 */
function TimeLeft({ times }: { times: SessionTimes }) {
  const t = useTranslations("Session");
  const [now, setNow] = useState(times.renderedAt);
  const left = timeLeft(times.expiresAt, now);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function tick() {
      const current = Date.now();
      setNow(current);
      const next = timeLeft(times.expiresAt, current).nextChangeMs;
      timer = next === null ? undefined : setTimeout(tick, next);
    }
    // Timers sleep with a hidden tab: catch up when it shows again.
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      tick();
    }
    timer = setTimeout(tick, 0);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [times.expiresAt]);

  return (
    <p
      data-testid="time-left"
      data-warning={left.warning || undefined}
      className={cn(
        "flex shrink-0 items-center gap-2 text-sm tabular-nums",
        left.warning && "rounded-sm bg-warning px-1.5 py-0.5 font-medium text-warning-foreground",
      )}
    >
      <span>{t("timeLeft", left.parts)}</span>
      {left.warning ? <span>{t("exportWarning")}</span> : null}
    </p>
  );
}

/** [Delete now] (M89): asks, then deletes the session and opens the start page with a message. */
function DeleteNowButton() {
  const t = useTranslations("Session");
  const session = useProjectStore((s) => s.project);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function remove() {
    setOpen(false);
    startTransition(async () => {
      try {
        await deleteSessionNow(session);
      } catch (error) {
        trackOnRedirect(error, "delete-now"); // analytics (M100): the redirect means it was deleted
        unstable_rethrow(error); // the redirect to the start page
        toast.error(t("deleteFailed"));
      }
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" disabled={pending} onClick={() => setOpen(true)}>
        <Trash2Icon aria-hidden />
        {t("deleteNow")}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              {t("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * The session may be gone (M86): when an action fails, the page is refreshed, which shows the gone
 * page if it is (M90), and changes nothing otherwise (the store keeps the failure message).
 */
function GoneOnFailure() {
  const store = useProjectStoreApi();
  const router = useRouter();
  useEffect(
    () =>
      store.subscribe((state, previous) => {
        if (actionFailed(state) && !actionFailed(previous)) router.refresh();
      }),
    [store, router],
  );
  return null;
}
