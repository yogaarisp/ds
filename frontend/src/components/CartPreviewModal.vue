<script setup>
import { watch, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useCartStore } from '@/stores/cart'
import LazyImage from './LazyImage.vue'
import DsButton from './customer/DsButton.vue'

const props = defineProps({
  show: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close'])

const router = useRouter()
const cartStore = useCartStore()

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
    if (isOpen) lockBodyScroll()
    else unlockBodyScroll()
  },
  { immediate: true }
)

onUnmounted(() => {
  unlockBodyScroll()
})

function formatCurrency(value) {
  const num = Math.round(Number(value) || 0)
  return 'Rp' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function handleCheckout() {
  router.push('/customer/cart')
  emit('close')
}

function handleClearAll() {
  cartStore.clearCart()
  emit('close')
}
</script>

<template>
  <div class="fixed inset-0 z-[55] pointer-events-none flex flex-col justify-end items-center overscroll-none ds-motion">
    <!-- Backdrop -->
    <Transition name="fade">
      <div
        v-if="show"
        class="absolute inset-0 bg-black/50 pointer-events-auto touch-none"
        @click="emit('close')"
        @wheel.prevent
        @touchmove.prevent
      ></div>
    </Transition>

    <!-- Sheet Content -->
    <Transition name="slide-up">
      <div
        v-if="show"
        role="dialog"
        aria-modal="true"
        aria-label="Ringkasan Keranjang"
        class="relative w-full max-w-md bg-ds-surface text-ds-on-surface font-body rounded-t-ds-xl border border-ds-outline-variant shadow-[0_-8px_32px_rgba(38,24,20,0.18)] pointer-events-auto flex flex-col max-h-[82vh] overflow-hidden"
      >
        <!-- Header -->
        <header class="flex items-center justify-between px-page-margin py-gutter-md border-b border-ds-outline-variant shrink-0 bg-ds-surface">
          <div class="flex items-center gap-gutter-sm">
            <h3 class="font-title text-title-md text-ds-on-surface">Keranjang</h3>
            <span class="px-gutter-sm py-0.5 rounded-full bg-ds-surface-container text-ds-primary font-label text-label-md tabular-nums">
              {{ cartStore.totalItems }} item
            </span>
          </div>

          <div class="flex items-center gap-gutter-sm">
            <button
              v-if="cartStore.cart.length > 0"
              type="button"
              @click="handleClearAll"
              class="inline-flex items-center gap-1 font-label text-label-md text-ds-on-surface-variant hover:text-ds-error transition-colors"
            >
              <span class="material-symbols-outlined text-title-sm" aria-hidden="true">delete</span>
              <span>Hapus</span>
            </button>
            <DsButton variant="icon" size="sm" aria-label="Tutup" @click="emit('close')">
              <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </DsButton>
          </div>
        </header>

        <!-- Scrollable List -->
        <div class="overflow-y-auto overscroll-contain px-page-margin py-gutter-md flex-1">
          <div
            v-if="cartStore.cart.length > 0"
            class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant divide-y divide-ds-outline-variant overflow-hidden"
          >
            <div v-for="item in cartStore.cart" :key="item.cart_id" class="p-gutter-md flex gap-gutter-md items-center">
              <!-- Image -->
              <div class="w-14 h-14 shrink-0 bg-ds-surface-low rounded-ds overflow-hidden border border-ds-outline-variant">
                <LazyImage
                  v-if="item.image"
                  :src="item.image"
                  :alt="item.name"
                  class="w-full h-full object-cover block"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-ds-primary/60">
                  <span class="material-symbols-outlined text-[24px]" aria-hidden="true">ramen_dining</span>
                </div>
              </div>

              <!-- Details -->
              <div class="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                <h4 class="font-title text-title-sm text-ds-on-surface line-clamp-1">
                  {{ item.name }}
                </h4>
                <p class="font-body text-body-sm text-ds-on-surface-variant">
                  <span v-if="item.pcs || item.total_quantity">{{ item.pcs || item.total_quantity }} pcs · </span>
                  <span>{{ item.type === 'package' ? 'Paket Hemat' : 'Satuan' }}</span>
                </p>

                <div class="flex items-center justify-between pt-0.5">
                  <span class="font-label text-label-lg text-ds-primary tabular-nums">
                    {{ formatCurrency(item.price) }}
                  </span>

                  <!-- Qty Control -->
                  <div class="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      :aria-label="'Kurangi ' + item.name"
                      @click="cartStore.updateQuantity(item.cart_id, item.quantity - 1)"
                      class="w-7 h-7 rounded-full bg-ds-surface-container border border-ds-outline-variant inline-flex items-center justify-center text-ds-on-surface hover:bg-ds-surface-high active:scale-90 transition-transform"
                    >
                      <span class="material-symbols-outlined text-body-md" aria-hidden="true">remove</span>
                    </button>
                    <span class="font-label text-label-md text-ds-on-surface w-4 text-center tabular-nums">
                      {{ item.quantity }}
                    </span>
                    <button
                      type="button"
                      :aria-label="'Tambah ' + item.name"
                      @click="cartStore.updateQuantity(item.cart_id, item.quantity + 1)"
                      class="w-7 h-7 rounded-full bg-ds-surface-container border border-ds-outline-variant inline-flex items-center justify-center text-ds-primary hover:bg-ds-surface-high active:scale-90 transition-transform"
                    >
                      <span class="material-symbols-outlined text-body-md" aria-hidden="true">add</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-else class="flex flex-col items-center justify-center py-10 text-ds-on-surface-variant gap-gutter-sm">
            <span class="material-symbols-outlined text-[36px] text-ds-primary/50" aria-hidden="true">shopping_bag</span>
            <p class="font-body text-body-sm">Keranjang masih kosong</p>
          </div>
        </div>

        <!-- Sticky Footer -->
        <footer
          v-if="cartStore.cart.length > 0"
          class="shrink-0 bg-ds-surface-lowest border-t border-ds-outline-variant px-page-margin pt-gutter-md flex items-center justify-between gap-gutter-md"
          style="padding-bottom: max(1rem, env(safe-area-inset-bottom));"
        >
          <div class="flex flex-col min-w-0">
            <span class="font-body text-body-sm text-ds-on-surface-variant">Subtotal</span>
            <span class="font-title text-headline-md text-ds-on-surface tabular-nums">
              {{ formatCurrency(cartStore.subtotal) }}
            </span>
          </div>

          <DsButton variant="primary" size="md" class="px-gutter-xl py-gutter-md" @click="handleCheckout">
            <span>Lihat Keranjang</span>
          </DsButton>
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
  transition: transform 220ms cubic-bezier(0.2, 0, 0, 1);
}

.slide-up-leave-active {
  transition: transform 150ms cubic-bezier(0.3, 0, 1, 1);
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
}
</style>
