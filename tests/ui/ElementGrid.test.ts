import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { elementOptions } from "../../src/core/menus";
import ElementGrid from "../../src/ui/ElementGrid.vue";

describe("ElementGrid", () => {
  beforeEach(() => {
    // Swatch colours follow the theme in the display store
    setActivePinia(createPinia());
  });

  it("emits the picked element", async () => {
    const wrapper = mount(ElementGrid, {
      props: { options: elementOptions() },
    });

    await wrapper.get('[data-element="Cl"]').trigger("click");

    expect(wrapper.emitted("pick")).toEqual([["Cl"]]);
  });

  it("greys out unavailable elements and explains why", () => {
    const options = elementOptions((symbol) =>
      symbol === "C" ? { ok: true } : { ok: false, reason: "No room" },
    );
    const wrapper = mount(ElementGrid, { props: { options } });

    expect(
      wrapper.get('[data-element="C"]').attributes("disabled"),
    ).toBeUndefined();
    const oxygen = wrapper.get('[data-element="O"]');
    expect(oxygen.attributes("disabled")).toBeDefined();
    expect(oxygen.attributes("title")).toBe("No room");
  });
});
