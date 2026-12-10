"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { createProjectStore, type ProjectState, type ProjectStore } from "./project-store";

const ProjectStoreContext = createContext<ProjectStore | null>(null);

/** One store per open project: render it with `key={project}`. */
export function ProjectStoreProvider({ project, children }: { project: string; children: ReactNode }) {
  const [store] = useState(() => createProjectStore(project));
  return <ProjectStoreContext value={store}>{children}</ProjectStoreContext>;
}

export function useProjectStore<T>(selector: (state: ProjectState) => T): T {
  const store = useContext(ProjectStoreContext);
  if (!store) throw new Error("useProjectStore needs a ProjectStoreProvider");
  return useStore(store, selector);
}
