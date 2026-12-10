import { describe, expect, it } from "vitest";
import { readConfig } from "./config";

describe("readConfig", () => {
  it("uses the defaults when nothing is set", () => {
    expect(readConfig({})).toEqual({ projectsDir: "./projects", maxPhotos: 100 });
  });

  it("reads PROJECTS_DIR and MAX_PHOTOS from the environment", () => {
    expect(readConfig({ PROJECTS_DIR: "/data/projects", MAX_PHOTOS: "25" })).toEqual({
      projectsDir: "/data/projects",
      maxPhotos: 25,
    });
  });

  it("falls back to the default limit when MAX_PHOTOS is not a positive whole number", () => {
    expect(readConfig({ MAX_PHOTOS: "abc" }).maxPhotos).toBe(100);
    expect(readConfig({ MAX_PHOTOS: "0" }).maxPhotos).toBe(100);
    expect(readConfig({ MAX_PHOTOS: "2.5" }).maxPhotos).toBe(100);
  });
});
