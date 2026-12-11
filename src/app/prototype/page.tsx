import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { config } from "@/lib/config";
import { LayoutPrototype } from "./layout-prototype";

/**
 * Throwaway layout prototype (Task 5). Open in dev; in a production build a 404
 * unless `ALLOW_PROTOTYPE=true` in `.env`.
 */
export default function PrototypePage() {
  return (
    <Suspense fallback={null}>
      <Prototype />
    </Suspense>
  );
}

/** Checked on every request, so the setting is read when the server runs, not at build time. */
async function Prototype() {
  await connection();
  if (process.env.NODE_ENV === "production" && !config.allowPrototype) notFound();
  return <LayoutPrototype />;
}
