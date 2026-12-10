"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DeleteDialog } from "./delete-dialog";
import { RenameDialog } from "./rename-dialog";

/** One project in the home list, with its "⋯" menu (spec §4 Home screen). */
export function ProjectRow({ name }: { name: string }) {
  const t = useTranslations("Home");
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const openChange = (kind: "rename" | "delete") => (open: boolean) => setDialog(open ? kind : null);

  return (
    <li className="flex items-center justify-between gap-2 border-b px-4 py-1.5 last:border-b-0 hover:bg-muted/50">
      <Link
        href={`/projects/${encodeURIComponent(name)}`}
        className="min-w-0 flex-1 truncate rounded-sm py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {name}
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label={t("projectActions", { name })} />
          }
        >
          <EllipsisIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setDialog("rename")}>
            <PencilIcon aria-hidden />
            {t("rename")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => setDialog("delete")}>
            <Trash2Icon aria-hidden />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <RenameDialog name={name} open={dialog === "rename"} onOpenChange={openChange("rename")} />
      <DeleteDialog name={name} open={dialog === "delete"} onOpenChange={openChange("delete")} />
    </li>
  );
}
