import { describe, expect, it } from "vitest";
import { pageAnswer, pageHeaders } from "./pages";

const ID = "0b7f4c6e-3a1d-4f2b-9c8e-5d6a7b8c9d0e";
const alive = async (id: string) => id === ID;
const nothingAlive = async () => false;

describe("pageAnswer in the local mode (M80)", () => {
  it("leaves the project pages and the home screen alone", async () => {
    expect(await pageAnswer("/", "local", nothingAlive)).toBe("ok");
    expect(await pageAnswer("/projects/Holiday", "local", nothingAlive)).toBe("ok");
  });

  it("answers not found for a session address, without looking it up", async () => {
    let asked = false;
    const spy = async () => ((asked = true), true);
    expect(await pageAnswer(`/s/${ID}`, "local", spy)).toBe("not-found");
    expect(asked).toBe(false);
  });

  it("answers not found for the legal page (M97: hosted mode only)", async () => {
    expect(await pageAnswer("/legal", "local", nothingAlive)).toBe("not-found");
    expect(await pageAnswer("/legal/", "local", nothingAlive)).toBe("not-found");
  });
});

describe("pageAnswer in the hosted mode (M84, M90, M91)", () => {
  const hosted = (path: string, isAlive = alive) => pageAnswer(path, "hosted_single_session", isAlive);

  it("shows an alive session", async () => {
    expect(await hosted(`/s/${ID}`)).toBe("ok");
  });

  it("answers gone for an unknown, expired or malformed session ID", async () => {
    expect(await hosted(`/s/${ID}`, nothingAlive)).toBe("gone");
    expect(await hosted("/s/abc")).toBe("gone");
    expect(await hosted("/s/")).toBe("gone");
    expect(await hosted(`/s/${ID}/more`)).toBe("gone");
  });

  it("answers not found for the project pages", async () => {
    expect(await hosted("/projects")).toBe("not-found");
    expect(await hosted("/projects/Holiday")).toBe("not-found");
    expect(await hosted("/projects/a/b")).toBe("not-found");
  });

  it("leaves the start page and other pages alone", async () => {
    expect(await hosted("/")).toBe("ok");
    expect(await hosted("/projectsX")).toBe("ok");
    expect(await hosted("/legal")).toBe("ok");
  });
});

describe("pageHeaders (M101)", () => {
  it("tells the browser to send no referrer in the hosted mode", () => {
    expect(pageHeaders("hosted_single_session")).toEqual({ "Referrer-Policy": "no-referrer" });
  });

  it("adds nothing in the local mode (M80)", () => {
    expect(pageHeaders("local")).toEqual({});
  });
});
