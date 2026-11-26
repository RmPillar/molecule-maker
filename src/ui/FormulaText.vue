<script setup lang="ts">
import { useInfoStore } from "../stores/info";

const info = useInfoStore();
</script>

<!-- The current molecule's formula, with subscript counts and net charge -->
<template>
  <template v-for="(part, i) in info.formula" :key="i">
    {{ part.symbol }}<sub v-if="part.count > 1">{{ part.count }}</sub>
  </template>
  <sup v-if="info.charge" data-testid="formula-charge">{{ info.charge }}</sup>
</template>
