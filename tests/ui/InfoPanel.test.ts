import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";

vi.mock("../../src/chem/services", () => ({
  chemClient: () => ({ smiles: () => new Promise(() => {}) }),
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
  imageUrl: "https://example.org/702.png",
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
    expect(section().text()).toContain("Known compound");
    expect(section().get('[data-testid="compound-title"]').text()).toBe(
      "Ethanol",
    );
    expect(section().get("img").attributes("src")).toBe(compound.imageUrl);
    expect(section().get('a[href*="compound/702"]').attributes("target")).toBe(
      "_blank",
    );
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
});
