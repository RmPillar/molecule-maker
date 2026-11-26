import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createMolecule } from "../../src/core/molecule";

const parse = vi.fn();
const diagram = vi.fn();
vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ parse, diagram }),
}));

const { default: CardDiagram } = await import("../../src/ui/CardDiagram.vue");

const DRAWING = {
  svg: '<svg viewBox="0 0 40 20"><line stroke="currentColor" /></svg>',
  width: 40,
  height: 20,
};

describe("CardDiagram", () => {
  beforeEach(() => {
    parse.mockReset().mockResolvedValue(createMolecule("C"));
    diagram.mockReset().mockResolvedValue(DRAWING);
  });

  it("draws a starter from its SMILES", async () => {
    const wrapper = mount(CardDiagram, { props: { source: { smiles: "C" } } });
    // Keeps its space while drawing
    expect(wrapper.find("svg").exists()).toBe(false);
    await flushPromises();

    expect(parse).toHaveBeenCalledWith("C");
    expect(diagram).toHaveBeenCalledWith(createMolecule("C"));
    expect(wrapper.find("svg").exists()).toBe(true);
    expect(wrapper.attributes("aria-hidden")).toBe("true");
  });

  it("draws a saved molecule directly, and only once per molecule", async () => {
    const molecule = createMolecule("O");
    const wrapper = mount(CardDiagram, { props: { source: { molecule } } });
    await flushPromises();
    // A new wrapper object around the same molecule doesn't redraw
    await wrapper.setProps({ source: { molecule } });
    await flushPromises();

    expect(parse).not.toHaveBeenCalled();
    expect(diagram).toHaveBeenCalledTimes(1);
    expect(wrapper.find("svg").exists()).toBe(true);
  });

  it("stays empty if the drawing fails", async () => {
    diagram.mockRejectedValue(new Error("worker crashed"));
    const wrapper = mount(CardDiagram, { props: { source: { smiles: "C" } } });
    await flushPromises();

    expect(wrapper.find("svg").exists()).toBe(false);
  });
});
