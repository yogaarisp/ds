<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import LazyImage from './LazyImage.vue'
import DsButton from './customer/DsButton.vue'

const props = defineProps({
  combination: {
    type: Object,
    required: true,
  },
  show: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'add-to-cart'])

const servingType = ref('hangat')
const quantity = ref(1)

const totalPcs = computed(() => {
  if (props.combination?.package?.total_quantity) return props.combination.package.total_quantity
  if (props.combination?.total_quantity) return props.combination.total_quantity
  if (props.combination?.items?.length) {
    const sum = props.combination.items.reduce((s, i) => s + (parseInt(i.quantity) || 0), 0)
    if (sum > 0) return sum
  }
  const match = `${props.combination?.parent_name || ''} ${props.combination?.name || ''} ${props.combination?.contents || ''}`.match(/\b(\d+)\s*(pcs|buah|biji|x)\b/i)
  return match ? parseInt(match[1]) : null
})

const heroImage = computed(() => {
  return props.combination?.display_image || props.combination?.image || null
})

const isOutOfStock = computed(() => {
  return typeof props.combination?.stock === 'number' && props.combination.stock <= 0
})

const maxQty = computed(() => {
  if (typeof props.combination?.stock === 'number' && props.combination.stock > 0) {
    return props.combination.stock
  }
  return 99
})

const heroBadge = computed(() => {
  if (props.combination?.parent_name) return props.combination.parent_name
  if (totalPcs.value) return `${totalPcs.value} pcs`
  return 'Favorit Dine-in'
})

const descriptionText = computed(() => {
  const raw = props.combination?.package?.description || props.combination?.description
  if (raw && String(raw).trim().length > 0) return String(raw).trim()
  if (totalPcs.value) {
    return `${totalPcs.value} pcs dimsum kukus hangat siap disajikan untuk pesananmu.`
  }
  return 'Dimsum kukus hangat buatan segar siap disajikan untuk pesananmu.'
})

// Reset state when modal opens/changes
const init = () => {
  servingType.value = 'hangat'
  quantity.value = 1
}

let prevBodyOverflow = ''
let prevHtmlOverflow = ''
let prevBodyOverscroll = ''
let prevHtmlOverscroll = ''
let isScrollLocked = false

function lockBodyScroll() {
  if (isScrollLocked || typeof document === 'undefined') return
  prevBodyOverflow = document.body.style.overflow
  prevHtmlOverflow = document.documentElement.style.overflow
  prevBodyOverscroll = document.body.style.overscrollBehavior
  prevHtmlOverscroll = document.documentElement.style.overscrollBehavior
  document.body.style.overflow = 'hidden'
  document.documentElement.style.overflow = 'hidden'
  document.body.style.overscrollBehavior = 'none'
  document.documentElement.style.overscrollBehavior = 'none'
  isScrollLocked = true
}

function unlockBodyScroll() {
  if (!isScrollLocked || typeof document === 'undefined') return
  document.body.style.overflow = prevBodyOverflow
  document.documentElement.style.overflow = prevHtmlOverflow
  document.body.style.overscrollBehavior = prevBodyOverscroll
  document.documentElement.style.overscrollBehavior = prevHtmlOverscroll
  isScrollLocked = false
}

watch(
  () => props.show,
  (isOpen) => {
    if (isOpen) {
      lockBodyScroll()
    } else {
      unlockBodyScroll()
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  unlockBodyScroll()
})

watch(
  [() => props.show, () => props.combination?.id],
  ([isOpen]) => {
    if (isOpen) {
      init()
    }
  }
)

// Compute dynamic details based on serving type
const currentDetails = computed(() => {
  const isFrozen = servingType.value === 'frozen'
  const discount = isFrozen ? 1000 : 0
  const basePrice = Number(props.combination.final_price ?? props.combination.base_price) || 0
  const price = basePrice - discount

  return {
    name: isFrozen ? `${props.combination.name} (Frozen)` : props.combination.name,
    price: price,
    is_frozen: isFrozen,
  }
})

function incrementQty() {
  if (quantity.value < maxQty.value) {
    quantity.value++
  }
}

function decrementQty() {
  if (quantity.value > 1) {
    quantity.value--
  }
}

function handleAdd() {
  if (isOutOfStock.value) return

  const pcs = totalPcs.value
  let finalName = currentDetails.value.name
  if (pcs && !/\b\d+\s*(pcs|buah|biji)\b/i.test(finalName)) {
    if (finalName.includes('(Frozen)')) {
      finalName = finalName.replace(/\(Frozen\)/gi, `(${pcs} pcs) (Frozen)`).trim()
    } else {
      finalName = `${finalName} (${pcs} pcs)`
    }
  }

  emit('add-to-cart', {
    ...props.combination,
    ...currentDetails.value,
    name: finalName,
    pcs: pcs,
    total_quantity: pcs,
    quantity: quantity.value,
  })
  emit('close')
}

function formatCurrency(value) {
  const num = Math.round(Number(value) || 0)
  return 'Rp' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
</script>

<template>
  <div class="fixed inset-0 z-[60] flex items-end justify-center sm:items-center pointer-events-none overscroll-none ds-motion">
    <!-- Backdrop -->
    <Transition name="fade" mode="out-in">
      <div
        v-if="show"
        class="absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity pointer-events-auto touch-none"
        @click="emit('close')"
        @wheel.prevent
        @touchmove.prevent
      ></div>
    </Transition>

    <!-- Sheet Container -->
    <Transition name="slide-up" mode="out-in">
      <div
        v-if="show"
        role="dialog"
        aria-modal="true"
        :aria-label="combination.name || 'Detail Menu'"
        class="relative w-full max-w-md bg-ds-surface text-ds-on-surface font-body rounded-t-ds-xl sm:rounded-ds-xl border border-ds-outline-variant overflow-hidden pointer-events-auto max-h-[92vh] flex flex-col shadow-[0_-8px_32px_rgba(38,24,20,0.18)]"
      >
        <!-- iOS Grab Handle -->
        <div class="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0 bg-ds-surface">
          <span class="w-10 h-1 rounded-full bg-slate-300/80"></span>
        </div>

        <!-- Contextual Sticky Header -->
        <header class="shrink-0 bg-ds-surface border-b border-ds-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-gutter-md min-w-0">
            <DsButton
              variant="icon"
              size="sm"
              aria-label="Kembali ke menu"
              @click="emit('close')"
            >
              <span class="material-symbols-outlined text-title-md text-ds-on-surface" aria-hidden="true">arrow_back</span>
            </DsButton>
            <h2 class="font-title text-title-md text-ds-on-surface truncate">Detail Menu</h2>
          </div>

          <DsButton
            variant="icon"
            size="sm"
            aria-label="Tutup detail menu"
            @click="emit('close')"
          >
            <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </DsButton>
        </header>

        <!-- Scrollable Content -->
        <div class="flex-1 overflow-y-auto overscroll-contain no-scrollbar flex flex-col gap-section pb-6">

          <!-- Hero Product Image & Summary -->
          <section aria-label="Ringkasan Menu" class="flex flex-col">
            <div class="relative w-full h-60 bg-ds-surface-low overflow-hidden">
              <LazyImage
                v-if="heroImage"
                :src="heroImage"
                :alt="combination.name || 'Detail menu'"
                class="w-full h-full object-cover block"
              />
              <div
                v-else
                class="w-full h-full flex items-center justify-center text-ds-primary/60"
              >
                <span class="material-symbols-outlined text-[48px]" aria-hidden="true">ramen_dining</span>
              </div>

              <!-- Category / Pcs Badge -->
              <span
                class="absolute bottom-3 left-4 px-gutter-md py-gutter-xs rounded-full bg-ds-surface-lowest text-ds-primary border border-ds-outline-variant font-label text-label-md"
              >
                {{ heroBadge }}
              </span>

              <!-- Sold Out Overlay -->
              <div
                v-if="isOutOfStock"
                class="absolute inset-0 bg-ds-surface/75 flex items-center justify-center z-10"
              >
                <span class="font-label text-label-lg text-ds-error bg-ds-error-container border border-ds-error/30 px-gutter-lg py-gutter-sm rounded-full tracking-wide uppercase">
                  Stok Habis
                </span>
              </div>
            </div>

            <div class="px-page-margin pt-gutter-lg flex flex-col gap-gutter-sm">
              <div class="flex items-start justify-between gap-gutter-md">
                <h3 class="font-headline text-headline-lg-mobile text-ds-on-surface leading-tight">
                  {{ combination.name }}
                </h3>
                <span class="font-title text-headline-md text-ds-primary tabular-nums shrink-0 leading-tight">
                  {{ formatCurrency(currentDetails.price) }}
                </span>
              </div>

              <p class="font-body text-body-md text-ds-on-surface-variant leading-relaxed">
                {{ descriptionText }}
              </p>

              <div v-if="typeof combination.stock === 'number'" class="flex items-center gap-gutter-xs pt-gutter-xs">
                <span
                  class="w-2 h-2 rounded-full"
                  :class="isOutOfStock ? 'bg-ds-error' : 'bg-emerald-600'"
                ></span>
                <span
                  class="font-label text-label-sm tabular-nums"
                  :class="isOutOfStock ? 'text-ds-error' : 'text-ds-on-surface-variant'"
                >
                  {{ isOutOfStock ? 'Stok sedang habis' : `Tersedia ${combination.stock} paket` }}
                </span>
              </div>
            </div>
          </section>

          <!-- Isi Paket (Real Variants List) -->
          <section
            v-if="(combination.items && combination.items.length > 0) || combination.contents"
            aria-label="Isi Paket"
            class="px-page-margin flex flex-col gap-gutter-md"
          >
            <div class="flex items-center justify-between gap-gutter-sm">
              <div>
                <h4 class="font-title text-title-md text-ds-on-surface">Isi Paket</h4>
                <p class="font-body text-body-sm text-ds-on-surface-variant">Kombinasi varian dalam paket ini</p>
              </div>
              <span
                v-if="totalPcs"
                class="px-gutter-md py-gutter-xs rounded-full bg-ds-surface-container text-ds-primary border border-ds-outline-variant font-label text-label-md tabular-nums shrink-0"
              >
                {{ totalPcs }} pcs
              </span>
            </div>

            <div
              v-if="combination.items && combination.items.length > 0"
              class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant divide-y divide-ds-outline-variant"
            >
              <div
                v-for="(item, idx) in combination.items"
                :key="item.id || idx"
                class="p-gutter-md flex items-center justify-between gap-gutter-md"
              >
                <div class="flex items-center gap-gutter-md min-w-0">
                  <div class="w-8 h-8 rounded-ds bg-ds-surface-low border border-ds-outline-variant flex items-center justify-center shrink-0">
                    <span class="material-symbols-outlined text-title-sm text-ds-primary" aria-hidden="true">restaurant</span>
                  </div>
                  <p class="font-title text-title-sm text-ds-on-surface truncate">
                    {{ item.product?.name || 'Varian Dimsum' }}
                  </p>
                </div>

                <span class="shrink-0 px-gutter-sm py-0.5 rounded-full bg-ds-surface-container text-ds-primary border border-ds-outline-variant font-label text-label-sm tabular-nums">
                  {{ item.quantity }} pcs
                </span>
              </div>
            </div>

            <div
              v-else
              class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant p-gutter-md"
            >
              <p class="font-body text-body-md text-ds-on-surface">
                {{ combination.contents }}
              </p>
            </div>
          </section>

        </div>

        <!-- Sticky Bottom Order Action Bar -->
        <footer
          class="shrink-0 bg-ds-surface-lowest border-t border-ds-outline-variant px-page-margin pt-gutter-md flex items-center justify-between gap-gutter-md"
          style="padding-bottom: max(1rem, env(safe-area-inset-bottom));"
        >
          <!-- Quantity Stepper -->
          <div class="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              aria-label="Kurangi jumlah paket"
              @click="decrementQty"
              :disabled="quantity <= 1 || isOutOfStock"
              class="w-10 h-10 rounded-full bg-ds-surface-container text-ds-on-surface border border-ds-outline-variant inline-flex items-center justify-center transition-colors duration-state-change ease-state-change hover:bg-ds-surface-high active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
            >
              <span class="material-symbols-outlined text-title-md" aria-hidden="true">remove</span>
            </button>
            <span class="font-title text-title-md text-ds-on-surface w-6 text-center tabular-nums">
              {{ quantity }}
            </span>
            <button
              type="button"
              aria-label="Tambah jumlah paket"
              @click="incrementQty"
              :disabled="quantity >= maxQty || isOutOfStock"
              class="w-10 h-10 rounded-full bg-ds-surface-container text-ds-primary border border-ds-outline-variant inline-flex items-center justify-center transition-colors duration-state-change ease-state-change hover:bg-ds-surface-high active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
            >
              <span class="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
            </button>
          </div>

          <!-- Primary Add to Cart CTA -->
          <button
            id="modal-add-to-cart-btn"
            type="button"
            @click="handleAdd"
            :disabled="isOutOfStock"
            class="flex-1 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-ds-primary text-ds-on-primary font-label text-label-lg transition-all duration-state-change ease-state-change hover:bg-ds-primary-container active:scale-95 disabled:bg-ds-surface-highest disabled:text-ds-on-surface-variant disabled:pointer-events-none"
          >
            <span class="tabular-nums truncate">
              {{ isOutOfStock ? 'Stok Habis' : `Tambah · ${formatCurrency(currentDetails.price * quantity)}` }}
            </span>
          </button>
        </footer>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 220ms cubic-bezier(0.2, 0, 0, 1);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-up-enter-active {
  transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.slide-up-leave-active {
  transition: transform 240ms cubic-bezier(0.4, 0, 1, 1);
  will-change: transform;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
}
</style>
