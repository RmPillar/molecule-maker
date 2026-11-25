import { describe, expect, it } from "vitest";
import {
  canRedo,
  canUndo,
  createHistory,
  record,
  redo,
  undo,
} from "../../src/core/history";

describe("history", () => {
  it("undoes and redoes in order", () => {
    let history = createHistory("a");
    history = record(history, "b");
    history = record(history, "c");

    history = undo(history);
    expect(history.present).toBe("b");
    history = undo(history);
    expect(history.present).toBe("a");
    expect(canUndo(history)).toBe(false);

    history = redo(history);
    expect(history.present).toBe("b");
    history = redo(history);
    expect(history.present).toBe("c");
    expect(canRedo(history)).toBe(false);
  });

  it("clears redo when a new entry is recorded", () => {
    let history = record(record(createHistory("a"), "b"), "c");
    history = undo(history);
    history = record(history, "d");

    expect(history.present).toBe("d");
    expect(canRedo(history)).toBe(false);
    expect(history.past).toEqual(["a", "b"]);
  });

  it("ignores recording the same value", () => {
    const history = createHistory("a");

    expect(record(history, "a")).toBe(history);
  });

  it("is a no-op to undo or redo past the ends", () => {
    const history = createHistory("a");

    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it("drops the oldest entries beyond the limit", () => {
    let history = createHistory(0);
    for (let i = 1; i <= 5; i++) {
      history = record(history, i, 3);
    }

    expect(history.past).toEqual([2, 3, 4]);
    expect(history.present).toBe(5);
  });
});
