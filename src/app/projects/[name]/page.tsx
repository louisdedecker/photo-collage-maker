import { Suspense } from "react";
import { config } from "@/lib/config";
import { TopBar } from "@/components/project/top-bar";
import { LeftPane } from "@/components/project/left-pane";
import { WorkArea } from "@/components/project/work-area";
import { StatusBar } from "@/components/project/status-bar";

/** Project screen (spec §4). Placeholder content; wired up from Task 12 on. */
export default function ProjectPage({ params }: PageProps<"/projects/[name]">) {
  return (
    <div className="flex h-dvh flex-col">
      <Suspense fallback={null}>
        <ProjectScreen params={params} />
      </Suspense>
    </div>
  );
}

async function ProjectScreen({ params }: { params: PageProps<"/projects/[name]">["params"] }) {
  const name = decodeURIComponent((await params).name);

  return (
    <>
      <TopBar name={name} />
      <div className="flex min-h-0 flex-1">
        <LeftPane name={name} maxPhotos={config.maxPhotos} />
        <WorkArea />
      </div>
      <StatusBar />
    </>
  );
}
