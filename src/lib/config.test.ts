import { describe, expect, it } from "vitest";
import { readConfig } from "./config";

describe("readConfig", () => {
  it("uses the defaults when nothing is set", () => {
    expect(readConfig({})).toEqual({ projectsDir: "./projects", maxPhotos: 100, maxPhotoMb: 10, maxPhotoMp: 100, maxExportMp: 43, minFreeDiskMb: 1000, maxProjectMb: 1500, allowPrototype: false, appMode: "local", sessionHours: 4, maxSessions: 20, contactEmail: "", umamiScriptUrl: "", umamiWebsiteId: "", repositoryUrl: "" });
  });

  it("reads PROJECTS_DIR and MAX_PHOTOS from the environment", () => {
    expect(readConfig({ PROJECTS_DIR: "/data/projects", MAX_PHOTOS: "25" })).toEqual({
      projectsDir: "/data/projects",
      maxPhotos: 25,
      maxPhotoMb: 10,
      maxPhotoMp: 100,
      maxExportMp: 43,
      minFreeDiskMb: 1000,
      maxProjectMb: 1500,
      allowPrototype: false,
      appMode: "local",
      sessionHours: 4,
      maxSessions: 20,
      contactEmail: "",
      umamiScriptUrl: "",
      umamiWebsiteId: "",
      repositoryUrl: "",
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

  it("reads MAX_PHOTO_MP, and falls back to 100 MP when it's missing or not a positive whole number (M70)", () => {
    expect(readConfig({ MAX_PHOTO_MP: "1" }).maxPhotoMp).toBe(1);
    expect(readConfig({ MAX_PHOTO_MP: "" }).maxPhotoMp).toBe(100);
    expect(readConfig({ MAX_PHOTO_MP: "0" }).maxPhotoMp).toBe(100);
    expect(readConfig({ MAX_PHOTO_MP: "2.5" }).maxPhotoMp).toBe(100);
  });

  it("reads MAX_EXPORT_MP, and falls back to 43 MP when it's missing or not a positive whole number (M68)", () => {
    expect(readConfig({ MAX_EXPORT_MP: "200" }).maxExportMp).toBe(200);
    expect(readConfig({ MAX_EXPORT_MP: "" }).maxExportMp).toBe(43);
    expect(readConfig({ MAX_EXPORT_MP: "0" }).maxExportMp).toBe(43);
    expect(readConfig({ MAX_EXPORT_MP: "1.5" }).maxExportMp).toBe(43);
  });

  it("reads MIN_FREE_DISK_MB, and falls back to 1000 MB when it's missing or not a positive whole number (M75)", () => {
    expect(readConfig({ MIN_FREE_DISK_MB: "5000" }).minFreeDiskMb).toBe(5000);
    expect(readConfig({ MIN_FREE_DISK_MB: "" }).minFreeDiskMb).toBe(1000);
    expect(readConfig({ MIN_FREE_DISK_MB: "0" }).minFreeDiskMb).toBe(1000);
    expect(readConfig({ MIN_FREE_DISK_MB: "1.5" }).minFreeDiskMb).toBe(1000);
  });

  it("reads MAX_PROJECT_MB, and falls back to 1500 MB when it's missing or not a positive whole number (M76)", () => {
    expect(readConfig({ MAX_PROJECT_MB: "20" }).maxProjectMb).toBe(20);
    expect(readConfig({ MAX_PROJECT_MB: "" }).maxProjectMb).toBe(1500);
    expect(readConfig({ MAX_PROJECT_MB: "0" }).maxProjectMb).toBe(1500);
    expect(readConfig({ MAX_PROJECT_MB: "1.5" }).maxProjectMb).toBe(1500);
  });

  it("reads ALLOW_PROTOTYPE, and keeps /prototype closed in production when it's missing or unclear", () => {
    expect(readConfig({ ALLOW_PROTOTYPE: "true" }).allowPrototype).toBe(true);
    expect(readConfig({ ALLOW_PROTOTYPE: " 1 " }).allowPrototype).toBe(true);
    expect(readConfig({ ALLOW_PROTOTYPE: "false" }).allowPrototype).toBe(false);
    expect(readConfig({ ALLOW_PROTOTYPE: "maybe" }).allowPrototype).toBe(false);
  });

  it("reads APP_MODE: hosted_single_session, else local, also when missing or unknown (M80)", () => {
    expect(readConfig({ APP_MODE: "hosted_single_session" }).appMode).toBe("hosted_single_session");
    expect(readConfig({ APP_MODE: " hosted_single_session " }).appMode).toBe("hosted_single_session");
    expect(readConfig({ APP_MODE: "local" }).appMode).toBe("local");
    expect(readConfig({ APP_MODE: "" }).appMode).toBe("local");
    expect(readConfig({ APP_MODE: "nonsense" }).appMode).toBe("local");
    expect(readConfig({ APP_MODE: "HOSTED" }).appMode).toBe("local");
  });

  it("reads SESSION_HOURS, and falls back to 4 hours when it's missing or not a positive whole number (M86)", () => {
    expect(readConfig({ SESSION_HOURS: "1" }).sessionHours).toBe(1);
    expect(readConfig({ SESSION_HOURS: "" }).sessionHours).toBe(4);
    expect(readConfig({ SESSION_HOURS: "0" }).sessionHours).toBe(4);
    expect(readConfig({ SESSION_HOURS: "0.5" }).sessionHours).toBe(4);
  });

  it("reads MAX_SESSIONS, and falls back to 20 when it's missing or not a positive whole number (M83)", () => {
    expect(readConfig({ MAX_SESSIONS: "1" }).maxSessions).toBe(1);
    expect(readConfig({ MAX_SESSIONS: "" }).maxSessions).toBe(20);
    expect(readConfig({ MAX_SESSIONS: "0" }).maxSessions).toBe(20);
    expect(readConfig({ MAX_SESSIONS: "abc" }).maxSessions).toBe(20);
  });

  it("reads REPOSITORY_URL, trimmed; empty when missing or not an http / https address", () => {
    const repo = "https://github.com/louisdedecker/photo-collage-maker";
    expect(readConfig({ REPOSITORY_URL: ` ${repo} ` }).repositoryUrl).toBe(repo);
    expect(readConfig({ REPOSITORY_URL: "" }).repositoryUrl).toBe("");
    expect(readConfig({ REPOSITORY_URL: "javascript:alert(1)" }).repositoryUrl).toBe("");
    expect(readConfig({ REPOSITORY_URL: "github.com/x" }).repositoryUrl).toBe("");
    expect(readConfig({}).repositoryUrl).toBe("");
  });

  it("reads CONTACT_EMAIL, trimmed, empty when missing (M98)", () => {
    expect(readConfig({ CONTACT_EMAIL: " privacy@supertoaster.be " }).contactEmail).toBe("privacy@supertoaster.be");
    expect(readConfig({ CONTACT_EMAIL: "" }).contactEmail).toBe("");
    expect(readConfig({}).contactEmail).toBe("");
  });

  it("reads UMAMI_SCRIPT_URL and UMAMI_WEBSITE_ID, trimmed, empty when missing (M99)", () => {
    const config = readConfig({ UMAMI_SCRIPT_URL: " https://u.example/script.js ", UMAMI_WEBSITE_ID: " abc " });
    expect(config.umamiScriptUrl).toBe("https://u.example/script.js");
    expect(config.umamiWebsiteId).toBe("abc");
    expect(readConfig({}).umamiScriptUrl).toBe("");
    expect(readConfig({}).umamiWebsiteId).toBe("");
  });
});
