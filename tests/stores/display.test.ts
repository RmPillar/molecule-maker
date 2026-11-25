import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useDisplayStore } from "../../src/stores/display";

describe("display store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("starts in simple mode and toggles", () => {
    const display = useDisplayStore();

    expect(display.mode).toBe("simple");
    display.toggle();
    expect(display.mode).toBe("realistic");
    display.toggle();
    expect(display.mode).toBe("simple");
  });

  it("clears a failed status when going back to simple", () => {
    const display = useDisplayStore();
    display.setMode("realistic");
    display.status = "failed";

    display.setMode("simple");

    expect(display.status).toBe("ready");
  });
});
