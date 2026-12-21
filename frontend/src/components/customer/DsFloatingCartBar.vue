<script setup>
defineProps({
  totalItems: {
    type: Number,
    required: true,
  },
  formattedTotal: {
    type: String,
    required: true,
  },
})

const emit = defineEmits(['preview', 'checkout'])
</script>

<template>
  <Transition name="ds-float-up">
    <div
      v-if="totalItems > 0"
      class="fixed inset-x-0 z-30 max-w-md mx-auto px-page-margin pointer-events-none"
      style="bottom: calc(max(1rem, env(safe-area-inset-bottom)) + 5rem);"
    >
      <div
        role="button"
        tabindex="0"
        @click="emit('preview')"
        @keydown.enter="emit('preview')"
        class="pointer-events-auto bg-ds-primary text-ds-on-primary rounded-full px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md shadow-[0_8px_20px_rgba(167,52,0,0.28)] cursor-pointer transition-transform duration-surface-enter ease-surface-enter active:scale-[0.98]"
      >
        <div class="flex items-center gap-gutter-sm min-w-0">
          <span class="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">shopping_bag</span>
          <span class="font-label text-label-md tabular-nums whitespace-nowrap">
            {{ totalItems }} item
          </span>
        </div>

        <button
          type="button"
          @click.stop="emit('checkout')"
          class="font-label text-label-lg tabular-nums whitespace-nowrap hover:underline focus:outline-none"
        >
          {{ formattedTotal }} · Lihat Keranjang
        </button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.ds-float-up-enter-active {
  transition: transform 220ms cubic-bezier(0.2, 0, 0, 1), opacity 220ms cubic-bezier(0.2, 0, 0, 1);
}
.ds-float-up-leave-active {
  transition: transform 150ms cubic-bezier(0.3, 0, 1, 1), opacity 150ms cubic-bezier(0.3, 0, 1, 1);
}
.ds-float-up-enter-from,
.ds-float-up-leave-to {
  transform: translateY(16px);
  opacity: 0;
}
</style>
