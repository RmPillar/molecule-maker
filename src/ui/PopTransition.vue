<script setup lang="ts">
import gsap from "gsap";

// "out-in" finishes the leaving element before the next one enters
defineProps<{ mode?: "out-in" | "in-out" }>();

// GSAP-driven enter/leave for menus and panels
function onEnter(el: Element, done: () => void) {
  gsap.fromTo(
    el,
    { autoAlpha: 0, scale: 0.96, y: -4 },
    {
      autoAlpha: 1,
      scale: 1,
      y: 0,
      duration: 0.16,
      ease: "power2.out",
      onComplete: done,
    },
  );
}

function onLeave(el: Element, done: () => void) {
  gsap.to(el, {
    autoAlpha: 0,
    scale: 0.97,
    duration: 0.1,
    ease: "power1.in",
    onComplete: done,
  });
}
</script>

<template>
  <Transition :css="false" :mode="mode" @enter="onEnter" @leave="onLeave">
    <slot />
  </Transition>
</template>
