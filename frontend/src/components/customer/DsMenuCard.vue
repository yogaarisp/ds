<script setup>
import LazyImage from '@/components/LazyImage.vue'

defineProps({
  image: {
    type: String,
    default: null,
  },
  title: {
    type: String,
    required: true,
  },
  subtitle: {
    type: String,
    default: '',
  },
  priceText: {
    type: String,
    required: true,
  },
  badge: {
    type: String,
    default: '',
  },
  addButtonId: {
    type: String,
    default: undefined,
  },
  addAriaLabel: {
    type: String,
    default: 'Tambah ke keranjang',
  },
})

const emit = defineEmits(['select', 'add'])
</script>

<template>
  <article
    @click="emit('select')"
    class="h-full bg-ds-surface-lowest rounded-[20px] border border-ds-outline-variant overflow-hidden flex flex-col justify-between cursor-pointer transition-colors duration-state-change ease-state-change hover:border-ds-outline active:scale-[0.99]"
  >
    <div>
      <div class="relative h-28 bg-ds-surface-container overflow-hidden">
        <LazyImage
          v-if="image"
          :src="image"
          :alt="title"
          class="w-full h-full object-cover block"
        />
        <div
          v-else
          class="w-full h-full flex items-center justify-center text-ds-primary/60"
        >
          <span class="material-symbols-outlined text-[32px]" aria-hidden="true">ramen_dining</span>
        </div>

        <span
          v-if="badge"
          class="absolute top-2 left-2 px-gutter-sm py-0.5 rounded-full bg-ds-surface-lowest text-ds-primary font-label text-label-md border border-ds-outline-variant"
        >
          {{ badge }}
        </span>
      </div>

      <header class="p-gutter-md pb-gutter-xs flex flex-col gap-gutter-xs">
        <h3 class="font-title text-title-sm text-ds-on-surface line-clamp-2 leading-snug">
          {{ title }}
        </h3>
        <p v-if="subtitle" class="font-body text-body-sm text-ds-on-surface-variant truncate">
          {{ subtitle }}
        </p>
      </header>
    </div>

    <footer class="px-gutter-md pb-gutter-md pt-gutter-xs flex items-center justify-between gap-gutter-xs">
      <span class="font-label text-label-lg text-ds-primary tabular-nums truncate">
        {{ priceText }}
      </span>
      <button
        :id="addButtonId"
        type="button"
        @click.stop="emit('add', $event)"
        :aria-label="addAriaLabel"
        class="shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full bg-ds-surface-container text-ds-primary border border-ds-outline-variant transition-transform duration-state-change ease-state-change hover:bg-ds-surface-high active:scale-90"
      >
        <span class="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
      </button>
    </footer>
  </article>
</template>
