"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { clearHandoff, createProjectStore, type ProjectState, type ProjectStore } from "./project-store";

const ProjectStoreContext = createContext<ProjectStore | null>(null);

/**
 * One store per open project: render it with `key={project}`. A project renamed in its Settings
 * opens at its new address with a new store, which takes over what the old one handed it.
 */
export function ProjectStoreProvider({
  project,
  maxPhotoMb,
  settingsOpen,
  children,
}: {
  project: string;
  /** Photos bigger than this, in MB, are left out in the browser before uploading (M71). */
  maxPhotoMb: number;
  /** The Settings section starts open (hosted mode). */
  settingsOpen?: boolean;
  children: ReactNode;
}) {
  const [store] = useState(() => createProjectStore(project, {}, { maxPhotoMb, settingsOpen }));
  useEffect(() => clearHandoff(project), [project]);
  return <ProjectStoreContext value={store}>{children}</ProjectStoreContext>;
}

/** The open project's store itself, to read its state after an action without re-rendering on it. */
export function useProjectStoreApi(): ProjectStore {
  const store = useContext(ProjectStoreContext);
  if (!store) throw new Error("useProjectStore needs a ProjectStoreProvider");
  return store;
}

export function useProjectStore<T>(selector: (state: ProjectState) => T): T {
  return useStore(useProjectStoreApi(), selector);
}
