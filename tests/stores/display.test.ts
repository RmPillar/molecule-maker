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

  it("reports no shape progress in stick mode", () => {
    const display = useDisplayStore();
    display.setMode("realistic");
    display.status = "calculating";

    display.setMode("stick");

    expect(display.mode).toBe("stick");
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

  it("resolves the theme, following the system in auto", () => {
    const display = useDisplayStore();
    expect(display.theme).toBe("auto");

    display.systemDark = true;
    expect(display.resolvedTheme).toBe("dark");
    display.systemDark = false;
    expect(display.resolvedTheme).toBe("light");

    display.setTheme("dark");
    expect(display.resolvedTheme).toBe("dark");
    display.setTheme("light");
    display.systemDark = true;
    expect(display.resolvedTheme).toBe("light");
  });

  it("hides bond lengths until asked", () => {
    const display = useDisplayStore();
    expect(display.measure).toBe("off");

    display.setMeasure("all");

    expect(display.measure).toBe("all");
  });
});
