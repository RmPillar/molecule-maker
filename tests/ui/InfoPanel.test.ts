import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { Builder } from "../core/helpers";

const diagram = vi.fn();
vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ smiles: () => new Promise(() => {}), diagram }),
  pubchemClient: () => ({ lookup: () => new Promise(() => {}) }),
}));

const { useLookupStore } = await import("../../src/stores/lookup");
const { useMoleculeStore } = await import("../../src/stores/molecule");
const { default: InfoPanel } = await import("../../src/ui/InfoPanel.vue");

const compound = {
  cid: 702,
  title: "Ethanol",
  iupacName: "ethanol",
  description: {
    text: "Ethanol is a primary alcohol.",
    source: "ChEBI",
    url: "https://example.org",
  },
  pageUrl: "https://pubchem.ncbi.nlm.nih.gov/compound/702",
};

describe("InfoPanel", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useMoleculeStore().reset(createMolecule("C"));
  });

  it("shows the name, formula, mass and empty slots", () => {
    const wrapper = mount(InfoPanel);

    expect(wrapper.get('[data-testid="molecule-name"]').text()).toBe("methane");
    expect(wrapper.get('[data-testid="formula"]').text()).toBe("CH4");
    expect(wrapper.text()).toContain("16.04 g/mol");
    expect(wrapper.text()).toContain("4 empty slots are counted as hydrogen");
  });

  it("shows the formula as the heading when there's no name", () => {
    // Methyl acetate: an ester, outside the namer, and PubChem hasn't answered
    const b = new Builder("C");
    const c2 = b.add(1);
    b.add(b.add(c2, "O"));
    b.order(c2, b.add(c2, "O"), 2);
    useMoleculeStore().reset(b.molecule);
    const wrapper = mount(InfoPanel);

    expect(wrapper.find('[data-testid="molecule-name"]').exists()).toBe(false);
    const formulas = wrapper.findAll('[data-testid="formula"]');
    expect(formulas).toHaveLength(1);
    expect(formulas[0]!.element.tagName).toBe("H2");
  });

  it("leads with a common name, with the IUPAC name beneath", async () => {
    const wrapper = mount(InfoPanel);
    expect(wrapper.find('[data-testid="display-name"]').exists()).toBe(false);

    useLookupStore().state = {
      status: "found",
      compound: { ...compound, cid: 297, title: "Marsh gas" },
    };
    await wrapper.vm.$nextTick();
    expect(wrapper.get('[data-testid="display-name"]').text()).toBe(
      "Marsh gas",
    );
    expect(wrapper.get('[data-testid="molecule-name"]').text()).toBe("methane");
  });

  it("shows each lookup state", async () => {
    const lookup = useLookupStore();
    const wrapper = mount(InfoPanel);
    const section = () => wrapper.get('[data-testid="lookup"]');

    lookup.state = { status: "loading" };
    await wrapper.vm.$nextTick();
    expect(section().text()).toContain("Looking up on PubChem");

    lookup.state = { status: "not-found" };
    await wrapper.vm.$nextTick();
    expect(section().text()).toContain("Not in PubChem");

    lookup.state = { status: "error", message: "Couldn't reach PubChem" };
    await wrapper.vm.$nextTick();
    expect(section().text()).toContain("Couldn't reach PubChem");
    expect(section().find("button").text()).toBe("Retry");

    lookup.state = { status: "found", compound };
    await wrapper.vm.$nextTick();
    expect(wrapper.get('[data-testid="known-compound"]').text()).toBe(
      "Known compound",
    );
    expect(
      wrapper.get('[data-testid="pubchem-link"]').attributes("target"),
    ).toBe("_blank");
  });

  it("shows the whole description in a scrolling details area", () => {
    useLookupStore().state = { status: "found", compound };
    const wrapper = mount(InfoPanel);

    expect(
      wrapper.get('[data-testid="compound-description"]').classes(),
    ).not.toContain("line-clamp-4");
    expect(wrapper.findAll("button").map((b) => b.text())).not.toContain(
      "Show more",
    );
    expect(wrapper.get("#info-details").classes()).toContain("overflow-y-auto");
  });

  it("toggles its details with an accessible button", async () => {
    const wrapper = mount(InfoPanel);
    const toggle = wrapper.get('[data-testid="info-toggle"]');

    expect(toggle.attributes("aria-expanded")).toBe("true");
    expect(toggle.attributes("aria-controls")).toBe("info-details");
    expect(wrapper.find("#info-details").exists()).toBe(true);

    await toggle.trigger("click");

    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(toggle.attributes("aria-label")).toBe("Show details");
    // Name, formula and mass stay outside the collapsible details
    expect(wrapper.get('[data-testid="molecule-name"]').text()).toBe("methane");
    expect(
      wrapper.get("#info-details").find('[data-testid="formula"]').exists(),
    ).toBe(false);
  });

  it("shows our own structure diagram, following the text colour", async () => {
    diagram.mockResolvedValue({
      svg: '<svg viewBox="0 0 80 40"><line stroke="currentColor" /></svg>',
      width: 80,
      height: 40,
    });
    useMoleculeStore().reset(createMolecule("C"));
    const wrapper = mount(InfoPanel);
    await flushPromises();

    const figure = wrapper.get('[data-testid="structure-diagram"]');
    expect(figure.attributes("role")).toBe("img");
    expect(figure.attributes("aria-label")).toBe(
      "Structure diagram of methane",
    );
    expect(figure.find("svg").exists()).toBe(true);
    // No PubChem image any more
    expect(wrapper.find("img").exists()).toBe(false);
  });
});
