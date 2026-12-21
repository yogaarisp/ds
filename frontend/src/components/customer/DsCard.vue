<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: {
    type: String,
    default: 'elevated', // elevated | low | interactive
    validator: (val) => ['elevated', 'low', 'interactive'].includes(val),
  },
  radius: {
    type: String,
    default: 'lg', // md | lg
    validator: (val) => ['md', 'lg'].includes(val),
  },
  padding: {
    type: String,
    default: 'md', // none | md | lg
    validator: (val) => ['none', 'md', 'lg'].includes(val),
  },
})

const classes = computed(() => {
  const variants = {
    elevated: 'bg-ds-surface-lowest border border-ds-outline-variant',
    low: 'bg-ds-surface-low border border-ds-outline-variant',
    interactive:
      'bg-ds-surface-low border border-ds-outline-variant transition-colors duration-state-change ease-state-change hover:bg-ds-surface-container',
  }

  const radii = {
    md: 'rounded-ds-md',
    lg: 'rounded-ds-lg',
  }

  const paddings = {
    none: 'p-0',
    md: 'p-gutter-md',
    lg: 'p-gutter-lg',
  }

  return [variants[props.variant], radii[props.radius], paddings[props.padding]]
})
</script>

<template>
  <div :class="classes">
    <slot />
  </div>
</template>
