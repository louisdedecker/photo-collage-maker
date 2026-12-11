"use client";

import { useSyncExternalStore } from "react";
import { joinContact, type ContactPieces } from "@/lib/contact";

const noSubscription = () => () => {};

/**
 * The contact address as a normal `mailto:` link (spec M98), put together in the browser from the
 * pieces the server sends: the server-rendered HTML holds nothing, so spam bots that don't run
 * scripts never see the address.
 */
export function ContactLink({ pieces, className }: { pieces: ContactPieces; className?: string }) {
  // False while rendering on the server and hydrating, true once in the browser.
  const inBrowser = useSyncExternalStore(noSubscription, () => true, () => false);
  if (!inBrowser) return null;
  const address = joinContact(pieces);
  return (
    <a href={`mailto:${address}`} className={className ?? "underline underline-offset-2 hover:text-foreground"}>
      {address}
    </a>
  );
}
