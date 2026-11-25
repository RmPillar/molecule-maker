<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import Experience from "./render/Experience";
import TopBar from "./ui/TopBar.vue";

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let experience: Experience | null = null;

onMounted(() => {
  if (!canvas.value) {
    return;
  }
  experience = new Experience(canvas.value);
  void experience.start();
});

onBeforeUnmount(() => {
  experience?.destroy();
  experience = null;
});
</script>

<template>
  <canvas ref="canvas" class="fixed inset-0 h-full w-full" />
  <div class="pointer-events-none fixed inset-0">
    <TopBar class="pointer-events-auto" />
  </div>
</template>
