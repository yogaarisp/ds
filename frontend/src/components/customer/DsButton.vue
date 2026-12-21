<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: {
    type: String,
    default: 'primary', // primary | secondary | icon | tonal
    validator: (val) => ['primary', 'secondary', 'icon', 'tonal'].includes(val),
  },
  size: {
    type: String,
    default: 'md', // sm | md
    validator: (val) => ['sm', 'md'].includes(val),
  },
  to: {
    type: [String, Object],
    default: null,
  },
  type: {
    type: String,
    default: 'button',
  },
  ariaLabel: {
    type: String,
    default: undefined,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
})

const classes = computed(() => {
  const base =
    'inline-flex items-center justify-center rounded-full font-label transition-all duration-state-change ease-state-change active:scale-95 disabled:opacity-50 disabled:pointer-events-none shrink-0'

  const variants = {
    primary:
      'bg-ds-primary text-ds-on-primary hover:bg-ds-primary-container',
    secondary:
      'bg-ds-surface-lowest text-ds-primary border border-ds-outline-variant hover:bg-ds-surface-low',
    tonal:
      'bg-ds-surface-container text-ds-primary border border-ds-outline-variant hover:bg-ds-surface-high',
    icon:
      'w-9 h-9 bg-ds-surface-lowest text-ds-on-surface-variant border border-ds-outline-variant hover:bg-ds-surface-low hover:text-ds-primary',
  }

  const sizes = {
    sm: props.variant === 'icon' ? 'w-9 h-9' : 'px-gutter-md py-gutter-sm gap-gutter-xs text-label-md',
    md: props.variant === 'icon' ? 'w-10 h-10' : 'px-gutter-lg py-gutter-sm gap-gutter-xs text-label-md',
  }

  return [base, variants[props.variant], sizes[props.size]]
})
</script>

<template>
  <router-link
    v-if="to"
    :to="to"
    :aria-label="ariaLabel"
    :class="classes"
  >
    <slot />
  </router-link>
  <button
    v-else
    :type="type"
    :aria-label="ariaLabel"
    :disabled="disabled"
    :class="classes"
  >
    <slot />
  </button>
</template>
