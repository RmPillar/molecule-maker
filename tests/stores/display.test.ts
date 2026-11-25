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

  it("counts fit requests so watchers can react to each one", () => {
    const display = useDisplayStore();

    display.requestFit();
    display.requestFit();

    expect(display.fitRequests).toBe(2);
  });

  it("shows the info panel's details by default", () => {
    const display = useDisplayStore();

    expect(display.infoOpen).toBe(true);
    display.setInfoOpen(false);
    expect(display.infoOpen).toBe(false);
  });
});
