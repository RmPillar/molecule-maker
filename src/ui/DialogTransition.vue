<script setup lang="ts">
import gsap from "gsap";

// A modal's backdrop only fades; the dialog inside pops like the other panels.
// Opacity rather than autoAlpha, so the dialog stays visible (and can take
// focus) from the moment it mounts.
const PANEL = '[role="dialog"]';

function onEnter(el: Element, done: () => void) {
  gsap.fromTo(
    el,
    { opacity: 0 },
    { opacity: 1, duration: 0.16, ease: "power2.out", onComplete: done },
  );
  const panel = el.querySelector(PANEL);
  if (panel) {
    gsap.fromTo(
      panel,
      { scale: 0.96, y: -4 },
      { scale: 1, y: 0, duration: 0.16, ease: "power2.out" },
    );
  }
}

function onLeave(el: Element, done: () => void) {
  gsap.to(el, {
    opacity: 0,
    duration: 0.1,
    ease: "power1.in",
    onComplete: done,
  });
  const panel = el.querySelector(PANEL);
  if (panel) {
    gsap.to(panel, { scale: 0.97, duration: 0.1, ease: "power1.in" });
  }
}
</script>

<template>
  <Transition :css="false" @enter="onEnter" @leave="onLeave">
    <slot />
  </Transition>
</template>
