import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import TopBar from "../src/ui/TopBar.vue";

describe("TopBar", () => {
  it("shows the app title", () => {
    const wrapper = mount(TopBar);

    expect(wrapper.get("h1").text()).toBe("Molecule Maker");
  });
});
