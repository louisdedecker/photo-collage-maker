import { describe, expect, it } from "vitest";
import { readConfig } from "./config";

describe("readConfig", () => {
  it("uses the defaults when nothing is set", () => {
    expect(readConfig({})).toEqual({ projectsDir: "./projects", maxPhotos: 100, maxPhotoMb: 10 });
  });

  it("reads PROJECTS_DIR and MAX_PHOTOS from the environment", () => {
    expect(readConfig({ PROJECTS_DIR: "/data/projects", MAX_PHOTOS: "25" })).toEqual({
      projectsDir: "/data/projects",
      maxPhotos: 25,
      maxPhotoMb: 10,
    });
  });

  it("falls back to the default limit when MAX_PHOTOS is not a positive whole number", () => {
    expect(readConfig({ MAX_PHOTOS: "abc" }).maxPhotos).toBe(100);
    expect(readConfig({ MAX_PHOTOS: "0" }).maxPhotos).toBe(100);
    expect(readConfig({ MAX_PHOTOS: "2.5" }).maxPhotos).toBe(100);
  });

  it("reads MAX_PHOTO_MB, and falls back to 10 MB when it's missing or not a positive whole number (M18b)", () => {
    expect(readConfig({ MAX_PHOTO_MB: "1" }).maxPhotoMb).toBe(1);
    expect(readConfig({ MAX_PHOTO_MB: " 25 " }).maxPhotoMb).toBe(25);
    expect(readConfig({ MAX_PHOTO_MB: "" }).maxPhotoMb).toBe(10);
    expect(readConfig({ MAX_PHOTO_MB: "abc" }).maxPhotoMb).toBe(10);
    expect(readConfig({ MAX_PHOTO_MB: "0" }).maxPhotoMb).toBe(10);
    expect(readConfig({ MAX_PHOTO_MB: "-3" }).maxPhotoMb).toBe(10);
  });
});
