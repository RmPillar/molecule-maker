import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMolecule } from "../../src/core/molecule";
import { useMoleculeStore } from "../../src/stores/molecule";
import { useDisplayStore } from "../../src/stores/display";
import ToolBar from "../../src/ui/Toolbar.vue";

describe("ToolBar", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const button = (wrapper: ReturnType<typeof mount>, label: string) =>
    wrapper
      .findAll("button")
      .find(
        (b) => b.text().includes(label) || b.attributes("aria-label") === label,
      )!;

  it("labels every button and shows its tooltip text", () => {
    const wrapper = mount(ToolBar);
    const labels = wrapper
      .findAll("nav button[aria-label]")
      .map((b) => b.attributes("aria-label"));

    expect(labels).toEqual([
      "New molecule",
      "Save",
      "Library",
      "Fit to view",
      "Display mode",
      "Bond lengths",
      "Theme",
      "Undo",
      "Redo",
      "Fill hydrogens",
    ]);
    // Hint text, then the shortcut
    expect(
      wrapper
        .findAll('[data-testid="tooltip"]')
        .some((t) => t.text().startsWith("Save/Download")),
    ).toBe(true);
  });

  it("picks the display mode from a pop-out menu", async () => {
    const display = useDisplayStore();
    const wrapper = mount(ToolBar, { attachTo: document.body });
    const toggle = button(wrapper, "Display mode");

    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);

    await toggle.trigger("click");
    expect(toggle.attributes("aria-expanded")).toBe("true");
    const items = wrapper.findAll('[role="menuitemradio"]');
    expect(items.map((i) => i.attributes("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
    ]);
    expect(items[2]!.text()).toContain("Stick");

    await items[1]!.trigger("click");
    expect(display.mode).toBe("realistic");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    wrapper.unmount();
  });

  it("enables undo and redo only when there's history", async () => {
    const molecule = useMoleculeStore();
    const wrapper = mount(ToolBar);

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
    const wrapper = mount(ToolBar);

    expect(wrapper.get('[data-testid="fillable"]').text()).toBe("4");

    await button(wrapper, "Fill hydrogens").trigger("click");

    expect(molecule.molecule.atoms).toHaveLength(5);
    expect(wrapper.find('[data-testid="fillable"]').exists()).toBe(false);
    expect(
      button(wrapper, "Fill hydrogens").attributes("disabled"),
    ).toBeDefined();
  });
});
