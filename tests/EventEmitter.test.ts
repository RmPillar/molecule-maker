import { describe, expect, it, vi } from "vitest";
import EventEmitter from "../src/render/utils/EventEmitter";

type Events = { tick: void; picked: { id: number } };

describe("EventEmitter", () => {
  it("calls listeners with the payload", () => {
    const emitter = new EventEmitter<Events>();
    const listener = vi.fn();

    emitter.on("picked", listener);
    emitter.trigger("picked", { id: 3 });

    expect(listener).toHaveBeenCalledWith({ id: 3 });
  });

  it("supports payload-less events", () => {
    const emitter = new EventEmitter<Events>();
    const listener = vi.fn();

    emitter.on("tick", listener);
    emitter.trigger("tick");
    emitter.trigger("tick");

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("unsubscribes via the returned function", () => {
    const emitter = new EventEmitter<Events>();
    const listener = vi.fn();

    const off = emitter.on("tick", listener);
    off();
    emitter.trigger("tick");

    expect(listener).not.toHaveBeenCalled();
  });

  it("off without a listener removes every listener for that event", () => {
    const emitter = new EventEmitter<Events>();
    const a = vi.fn();
    const b = vi.fn();
    const other = vi.fn();

    emitter.on("tick", a);
    emitter.on("tick", b);
    emitter.on("picked", other);
    emitter.off("tick");
    emitter.trigger("tick");
    emitter.trigger("picked", { id: 1 });

    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
    expect(other).toHaveBeenCalledOnce();
  });

  it("removeAllListeners clears everything", () => {
    const emitter = new EventEmitter<Events>();
    const listener = vi.fn();

    emitter.on("tick", listener);
    emitter.removeAllListeners();
    emitter.trigger("tick");

    expect(listener).not.toHaveBeenCalled();
  });
});
