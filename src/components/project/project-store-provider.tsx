"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { clearHandoff, createProjectStore, type ProjectState, type ProjectStore } from "./project-store";

const ProjectStoreContext = createContext<ProjectStore | null>(null);

/**
 * One store per open project: render it with `key={project}`. A project renamed in its Settings
 * opens at its new address with a new store, which takes over what the old one handed it.
 */
export function ProjectStoreProvider({ project, children }: { project: string; children: ReactNode }) {
  const [store] = useState(() => createProjectStore(project));
  useEffect(() => clearHandoff(project), [project]);
  return <ProjectStoreContext value={store}>{children}</ProjectStoreContext>;
}

export function useProjectStore<T>(selector: (state: ProjectState) => T): T {
  const store = useContext(ProjectStoreContext);
  if (!store) throw new Error("useProjectStore needs a ProjectStoreProvider");
  return useStore(store, selector);
}
