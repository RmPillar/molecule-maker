import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { bondBetween, createMolecule } from "../../src/core/molecule";
import { useInteractionStore } from "../../src/stores/interaction";
import { useMoleculeStore } from "../../src/stores/molecule";
import AtomMenu from "../../src/ui/AtomMenu.vue";
import BondMenu from "../../src/ui/BondMenu.vue";
import { Builder } from "../core/helpers";

describe("menus", () => {
  let molecule: ReturnType<typeof useMoleculeStore>;
  let interaction: ReturnType<typeof useInteractionStore>;

  beforeEach(() => {
    setActivePinia(createPinia());
    molecule = useMoleculeStore();
    interaction = useInteractionStore();
  });

  describe("AtomMenu", () => {
    it("shows slot usage and opens the add panel", async () => {
      molecule.reset(createMolecule("C"));
      interaction.select({ kind: "atom", id: 1 }, 0, 0);
      const wrapper = mount(AtomMenu, {
        props: { atomId: 1, panel: "actions" },
      });

      expect(wrapper.get('[data-testid="slots"]').text()).toBe(
        "0 of 4 bonds used",
      );

      await wrapper
        .findAll("button")
        .find((b) => b.text() === "Add atom or ring")!
        .trigger("click");
      expect(interaction.state).toMatchObject({ panel: "add" });
    });

    it("sets the charge, showing only the element's charges", async () => {
      molecule.reset(new Builder("O").fill().molecule);
      interaction.select({ kind: "atom", id: 1 }, 0, 0);
      const wrapper = mount(AtomMenu, {
        props: { atomId: 1, panel: "actions" },
      });
      const buttons = wrapper.findAll("[data-charge]");

      expect(buttons.map((b) => b.text())).toEqual(["−2", "−1", "0", "+1"]);
      expect(wrapper.get('[data-charge="0"]').attributes("aria-checked")).toBe(
        "true",
      );

      await wrapper.get('[data-charge="-1"]').trigger("click");
      expect(molecule.molecule.atoms[0]!.charge).toBe(-1);
      expect(wrapper.text()).toContain("Oxygen ion");
      expect(wrapper.get('[data-testid="slots"]').text()).toBe(
        "1 of 1 bonds used",
      );
    });

    it("has no charge row for a metal, which makes no bonds", () => {
      molecule.reset(createMolecule("Na"));
      const wrapper = mount(AtomMenu, {
        props: { atomId: 1, panel: "actions" },
      });

      expect(wrapper.find('[data-testid="charge-choice"]').exists()).toBe(
        false,
      );
      expect(wrapper.get('[data-testid="slots"]').text()).toBe(
        "Makes no bonds",
      );
    });

    it("explains why nothing can be added to a full atom", () => {
      molecule.reset(new Builder("C").fill().molecule);
      const wrapper = mount(AtomMenu, {
        props: { atomId: 1, panel: "actions" },
      });

      const add = wrapper
        .findAll("button")
        .find((b) => b.text() === "Add atom or ring")!;
      expect(add.attributes("disabled")).toBeDefined();
      expect(wrapper.text()).toContain("Carbon has no free bond slots");
    });

    it("adds the picked element or ring", async () => {
      molecule.reset(createMolecule("C"));
      interaction.select({ kind: "atom", id: 1 }, 0, 0);
      interaction.showAddPanel();
      const wrapper = mount(AtomMenu, { props: { atomId: 1, panel: "add" } });

      await wrapper.get('[data-ring="cyclopropane"]').trigger("click");

      expect(molecule.molecule.atoms).toHaveLength(4);
    });
  });

  describe("BondMenu", () => {
    it("shows hydrogens that will be removed and unavailable reasons", () => {
      const builder = new Builder("C");
      const o = builder.add(1, "O");
      molecule.reset(builder.fill().molecule);
      const bondId = bondBetween(molecule.molecule, 1, o)!.id;
      const wrapper = mount(BondMenu, { props: { bondId } });

      expect(wrapper.text()).toContain("C–O bond");
      expect(wrapper.get('[data-order="2"]').text()).toContain("Removes 2 H");
      const triple = wrapper.get('[data-order="3"]');
      expect(triple.attributes("disabled")).toBeDefined();
      expect(triple.text()).toContain("Oxygen can only form 2 bonds");
    });

    it("changes the order when an option is clicked", async () => {
      const builder = new Builder("C");
      const c2 = builder.add(1);
      molecule.reset(builder.molecule);
      const bondId = bondBetween(molecule.molecule, 1, c2)!.id;
      interaction.select({ kind: "bond", id: bondId }, 0, 0);
      const wrapper = mount(BondMenu, { props: { bondId } });

      await wrapper.get('[data-order="3"]').trigger("click");

      expect(bondBetween(molecule.molecule, 1, c2)!.order).toBe(3);
    });
  });
});
