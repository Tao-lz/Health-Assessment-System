<script setup lang="ts">
withDefaults(
  defineProps<{
    light?: boolean;
  }>(),
  {
    light: false,
  },
);
</script>

<template>
  <RouterLink class="brand" :class="{ 'brand--light': light }" to="/">
    <svg class="brand__symbol" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="currentColor" opacity=".12" />
      <path
        d="M10 24.5c4.2-1.1 6.2-4.2 8.8-9.4 2.2 3.2 4.1 5.1 6.1 5.1 1.8 0 3.1-1 5.1-3.7"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="2.7"
      />
      <circle cx="29.5" cy="15.8" r="2.2" fill="#d7ee7d" />
    </svg>
    <span class="brand__name">衡光</span>
    <span class="brand__latin">HENG HEALTH</span>
  </RouterLink>
</template>
