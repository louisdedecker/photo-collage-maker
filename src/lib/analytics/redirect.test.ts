import { describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { trackOnRedirect } from "./redirect";

function redirectError(): unknown {
  try {
    redirect("/s/abc");
  } catch (error) {
    return error;
  }
}

describe("trackOnRedirect (M100)", () => {
  it("sends the event when a server action ended with its redirect (it succeeded)", () => {
    const track = vi.fn();
    trackOnRedirect(redirectError(), "session-created", track);
    expect(track.mock.calls).toEqual([["session-created"]]);
  });

  it("sends nothing for any other error", () => {
    const track = vi.fn();
    trackOnRedirect(new Error("network"), "delete-now", track);
    trackOnRedirect(undefined, "delete-now", track);
    expect(track).not.toHaveBeenCalled();
  });
});
