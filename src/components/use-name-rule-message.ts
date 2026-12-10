"use client";

import { useTranslations } from "next-intl";
import { FORBIDDEN_NAME_CHARS, type NameRule } from "@/lib/storage/names";

/** The message for a broken project name rule (M3), for the rename dialog and the settings form. */
export function useNameRuleMessage(): (rule: NameRule) => string {
  const t = useTranslations("NameRules");
  return (rule) => (rule === "forbidden" ? t("forbidden", { chars: FORBIDDEN_NAME_CHARS.join(" ") }) : t(rule));
}
