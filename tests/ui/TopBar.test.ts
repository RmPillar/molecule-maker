import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { useMoleculeStore } from "../../src/stores/molecule";
import TopBar from "../../src/ui/TopBar.vue";

describe("TopBar", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const button = (wrapper: ReturnType<typeof mount>, label: string) =>
    wrapper
      .findAll("button")
      .find(
        (b) => b.text().includes(label) || b.attributes("aria-label") === label,
      )!;

  it("shows the app title", () => {
    expect(mount(TopBar).get("h1").text()).toBe("Molecule Maker");
  });

  it("enables undo and redo only when there's history", async () => {
    const molecule = useMoleculeStore();
    const wrapper = mount(TopBar);

    expect(button(wrapper, "Undo").attributes("disabled")).toBeDefined();
    expect(button(wrapper, "Redo").attributes("disabled")).toBeDefined();

    molecule.start("C");
    await wrapper.vm.$nextTick();
    expect(button(wrapper, "Undo").attributes("disabled")).toBeUndefined();

    await button(wrapper, "Undo").trigger("click");
    expect(molecule.isEmpty).toBe(true);
    expect(button(wrapper, "Redo").attributes("disabled")).toBeUndefined();
  });

  it("shows how many slots Fill hydrogens will fill, and fills them", async () => {
    const molecule = useMoleculeStore();
    molecule.reset(createMolecule("C"));
    const wrapper = mount(TopBar);

    expect(wrapper.get('[data-testid="fillable"]').text()).toBe("4");

    await button(wrapper, "Fill hydrogens").trigger("click");

    expect(molecule.molecule.atoms).toHaveLength(5);
    expect(wrapper.find('[data-testid="fillable"]').exists()).toBe(false);
    expect(
      button(wrapper, "Fill hydrogens").attributes("disabled"),
    ).toBeDefined();
  });
});
