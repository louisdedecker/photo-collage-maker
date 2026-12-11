import { describe, expect, it } from "vitest";
import { guardConsole, hideSessionIds } from "./logs";

const ID = "0b7f4c6e-3a1d-4f2b-9c8e-5d6a7b8c9d0e";

describe("hideSessionIds (M101)", () => {
  it("hides a session ID in a folder path and in a session address", () => {
    expect(hideSessionIds(`ENOENT: no such file or directory, open 'sessions/${ID}/sources/a.jpg'`)).toBe(
      "ENOENT: no such file or directory, open 'sessions/[session]/sources/a.jpg'",
    );
    expect(hideSessionIds(`GET https://collage.example/s/${ID}?x=1`)).toBe("GET https://collage.example/s/[session]?x=1");
  });

  it("hides every ID, upper case too", () => {
    expect(hideSessionIds(`${ID} and ${ID.toUpperCase()}`)).toBe("[session] and [session]");
  });

  it("leaves other text alone", () => {
    expect(hideSessionIds("Export failed: disk full")).toBe("Export failed: disk full");
  });
});

describe("guardConsole (M101)", () => {
  function fakeConsole() {
    const lines: string[] = [];
    const write = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
    return { lines, target: { log: write, info: write, warn: write, error: write, debug: write } };
  }

  it("hides session IDs in messages, format arguments and errors, for every level", () => {
    const { lines, target } = fakeConsole();
    guardConsole(target);
    target.error("Import failed", new Error(`No photo "a.jpg" in "${ID}"`));
    target.warn("Session %s is busy", ID);
    target.log({ project: ID });
    target.info(`/s/${ID}`);
    target.debug(ID);
    expect(lines.join("\n")).not.toContain(ID);
    expect(lines[0]).toContain('No photo "a.jpg" in "[session]"');
    expect(lines[1]).toBe("Session [session] is busy");
    expect(lines[2]).toContain("[session]");
    expect(lines[3]).toBe("/s/[session]");
  });

  it("guards a console only once", () => {
    const { lines, target } = fakeConsole();
    guardConsole(target);
    guardConsole(target);
    target.log("one line");
    expect(lines).toEqual(["one line"]);
  });
});
