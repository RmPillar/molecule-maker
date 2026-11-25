import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useToastStore } from "../../src/stores/toast";

describe("toast store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
  });
  afterEach(() => vi.useRealTimers());

  it("shows one message at a time and hides it after a while", () => {
    const toasts = useToastStore();
    toasts.show("First");
    toasts.show("Second");
    expect(toasts.toast?.message).toBe("Second");

    vi.advanceTimersByTime(3100);
    expect(toasts.toast).toBeNull();
  });

  it("keeps errors up longer", () => {
    const toasts = useToastStore();
    toasts.show("Oops", "error");

    vi.advanceTimersByTime(3100);
    expect(toasts.toast?.message).toBe("Oops");
    vi.advanceTimersByTime(3000);
    expect(toasts.toast).toBeNull();
  });
});
