<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: {
    type: String,
    default: 'action', // action | with-icon | active
    validator: (val) => ['action', 'with-icon', 'active'].includes(val),
  },
  icon: {
    type: String,
    default: '',
  },
  to: {
    type: [String, Object],
    default: null,
  },
  active: {
    type: Boolean,
    default: false,
  },
  type: {
    type: String,
    default: 'button',
  },
})

const classes = computed(() => {
  const base =
    'shrink-0 inline-flex items-center gap-gutter-xs rounded-full border border-ds-outline-variant font-label text-label-md transition-colors duration-state-change ease-state-change active:scale-95'

  if (props.active || props.variant === 'active') {
    return [base, 'px-gutter-lg py-gutter-sm bg-ds-primary text-ds-on-primary border-ds-primary']
  }

  if (props.variant === 'with-icon') {
    return [base, 'px-gutter-md py-gutter-sm bg-ds-surface-container text-ds-primary hover:bg-ds-surface-high']
  }

  return [base, 'px-gutter-lg py-gutter-sm bg-ds-surface-lowest text-ds-on-surface hover:bg-ds-surface-low']
})
</script>

<template>
  <router-link v-if="to" :to="to" :class="classes">
    <span v-if="icon" class="material-symbols-outlined text-title-sm" aria-hidden="true">{{ icon }}</span>
    <slot />
  </router-link>
  <button v-else :type="type" :class="classes">
    <span v-if="icon" class="material-symbols-outlined text-title-sm" aria-hidden="true">{{ icon }}</span>
    <slot />
  </button>
</template>
