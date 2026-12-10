import { Suspense } from "react";
import { notFound } from "next/navigation";
import { LayoutPrototype } from "./layout-prototype";

/** Throwaway layout prototype (Task 5). Dev only: a 404 in production builds. */
export default function PrototypePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <LayoutPrototype />
    </Suspense>
  );
}
