import { describe, expect, it } from "vitest";
import { createProjectStore } from "./project-store";
import { actionFailed, FAILURE_FLAGS } from "./failures";

describe("actionFailed (M86, M90: the next action after expiry shows the gone page)", () => {
  it("false while no action has failed", () => {
    expect(actionFailed(createProjectStore("P").getState())).toBe(false);
  });

  it("true as soon as any action of the project screen failed", () => {
    const store = createProjectStore("P");
    for (const flag of FAILURE_FLAGS) {
      store.setState({ [flag]: true });
      expect(actionFailed(store.getState())).toBe(true);
      store.setState({ [flag]: false });
    }
  });

  it("a failed rearrange, as the store sets it when the server refuses an expired session", async () => {
    const store = createProjectStore("P", {
      rearrange: () => Promise.reject(new Error("Not found")),
    });
    await store.getState().rearrange();
    expect(actionFailed(store.getState())).toBe(true);
  });
});
