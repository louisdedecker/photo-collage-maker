import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ProjectScreen } from "@/components/project/project-screen";
import { GonePage } from "@/components/start/gone-page";
import { config } from "@/lib/config";
import { findSession } from "@/lib/sessions";
import { storage } from "@/lib/storage";

/** The tab title in the interface language (M66); the root layout's is a static fallback. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("title") };
}

/**
 * A session's address (spec M84, hosted mode): the project screen of its collage, the project named
 * after the session ID. A session that isn't alive (expired, deleted, unknown, malformed) shows the
 * gone page (M90). In the local mode: not found. `src/proxy.ts` makes both a real 404.
 */
export default function SessionPage({ params }: PageProps<"/s/[sessionId]">) {
  return (
    <div className="flex h-dvh flex-col">
      <Suspense fallback={null}>
        <Session params={params} />
      </Suspense>
    </div>
  );
}

async function Session({ params }: { params: PageProps<"/s/[sessionId]">["params"] }) {
  const { sessionId } = await params;
  if (config.appMode !== "hosted_single_session") notFound();
  const session = await findSession(storage, sessionId, { sessionHours: config.sessionHours });
  if (!session) return <GonePage sessionHours={config.sessionHours} />;
  return <ProjectScreen name={session.id} />;
}
