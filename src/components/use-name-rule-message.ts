"use client";

import { useTranslations } from "next-intl";
import { FORBIDDEN_NAME_CHARS, MAX_NAME_LENGTH, type NameRule } from "@/lib/storage/names";

/** The message for a broken project name rule (M3, M73), for the rename dialog and the settings form. */
export function useNameRuleMessage(): (rule: NameRule) => string {
  const t = useTranslations("NameRules");
  return (rule) => {
    if (rule === "forbidden") return t("forbidden", { chars: FORBIDDEN_NAME_CHARS.join(" ") });
    if (rule === "too-long") return t("too-long", { max: MAX_NAME_LENGTH });
    return t(rule);
  };
}
