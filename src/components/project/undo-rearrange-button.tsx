"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjectStore } from "./project-store-provider";

/** Text fields keep their own Cmd+Z. */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * [Undo rearrange] (M45): shown only right after a Rearrange; the button or Cmd+Z (Ctrl+Z) puts
 * the layout from before it back, one step, no redo.
 */
export function UndoRearrangeButton() {
  const t = useTranslations("Project");
  const canUndo = useProjectStore((s) => s.canUndoRearrange);
  const undo = useProjectStore((s) => s.undoRearrange);

  useEffect(() => {
    if (!canUndo) return;
    function onKeyDown(event: KeyboardEvent) {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.shiftKey || event.altKey || event.key.toLowerCase() !== "z") return;
      if (event.defaultPrevented || isEditable(event.target)) return;
      event.preventDefault();
      void undo();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canUndo, undo]);

  if (!canUndo) return null;
  return (
    <Button variant="ghost" size="sm" aria-keyshortcuts="Meta+Z Control+Z" onClick={() => void undo()}>
      <Undo2Icon aria-hidden />
      {t("undoRearrange")}
    </Button>
  );
}
