<script setup>
import { watch, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import DsButton from './DsButton.vue'

const router = useRouter()
const authStore = useAuthStore()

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

function handleKeydown(e) {
  if (e.key === 'Escape' && authStore.showAuthPrompt) {
    authStore.closeAuthPrompt()
  }
}

watch(
  () => authStore.showAuthPrompt,
  (isOpen) => {
    if (isOpen) {
      lockBodyScroll()
      window.addEventListener('keydown', handleKeydown)
    } else {
      unlockBodyScroll()
      window.removeEventListener('keydown', handleKeydown)
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  unlockBodyScroll()
  window.removeEventListener('keydown', handleKeydown)
})

function goTo(path) {
  authStore.closeAuthPrompt()
  router.push(path)
}
</script>

<template>
  <div class="fixed inset-0 z-[80] flex items-end justify-center sm:items-center pointer-events-none overscroll-none ds-motion">
    <!-- Backdrop -->
    <Transition name="fade">
      <div
        v-if="authStore.showAuthPrompt"
        class="absolute inset-0 bg-black/50 pointer-events-auto touch-none"
        @click="authStore.closeAuthPrompt()"
        @wheel.prevent
        @touchmove.prevent
      ></div>
    </Transition>

    <!-- Warm iOS Bottom Sheet -->
    <Transition name="slide-up">
      <div
        v-if="authStore.showAuthPrompt"
        role="dialog"
        aria-modal="true"
        aria-label="Lanjutkan Pesananmu"
        class="relative w-full max-w-md bg-ds-surface text-ds-on-surface font-body rounded-t-ds-xl sm:rounded-ds-xl border border-ds-outline-variant shadow-[0_-8px_32px_rgba(38,24,20,0.18)] pointer-events-auto overflow-hidden"
        style="padding-bottom: max(1.25rem, env(safe-area-inset-bottom));"
      >
        <!-- Handle Bar & Close Button -->
        <div class="relative pt-3 pb-1 px-page-margin flex items-center justify-center">
          <span class="w-10 h-1 rounded-full bg-ds-outline-variant sm:hidden" aria-hidden="true"></span>
          <div class="absolute right-4 top-3">
            <DsButton
              variant="icon"
              size="sm"
              aria-label="Tutup"
              @click="authStore.closeAuthPrompt()"
            >
              <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </DsButton>
          </div>
        </div>

        <!-- Body -->
        <div class="px-page-margin pt-4 pb-2 flex flex-col items-center text-center gap-gutter-md">
          <div class="w-14 h-14 rounded-full bg-ds-surface-container border border-ds-outline-variant flex items-center justify-center text-ds-primary">
            <span class="material-symbols-outlined ms-filled text-[28px]" aria-hidden="true">loyalty</span>
          </div>

          <div class="flex flex-col gap-gutter-xs max-w-[300px]">
            <h2 class="font-headline text-headline-lg-mobile text-ds-on-surface leading-tight">
              Lanjutkan Pesananmu
            </h2>
            <p class="font-body text-body-md text-ds-on-surface-variant leading-relaxed">
              Masuk untuk simpan riwayat &amp; poin, atau daftar akun baru hanya dalam 1 menit.
            </p>
          </div>

          <!-- Primary & Secondary Pill Actions -->
          <div class="w-full flex flex-col gap-gutter-sm pt-2">
            <button
              type="button"
              @click="goTo('/customer/login')"
              class="w-full inline-flex items-center justify-center px-gutter-xl py-gutter-md rounded-full bg-ds-primary text-ds-on-primary font-label text-label-lg transition-all duration-state-change ease-state-change hover:bg-ds-primary-container active:scale-[0.98]"
            >
              Masuk ke Akun
            </button>

            <button
              type="button"
              @click="goTo('/customer/register')"
              class="w-full inline-flex items-center justify-center px-gutter-xl py-gutter-md rounded-full bg-ds-surface-lowest text-ds-primary border border-ds-outline-variant font-label text-label-lg transition-all duration-state-change ease-state-change hover:bg-ds-surface-low active:scale-[0.98]"
            >
              Daftar Akun Baru
            </button>
          </div>

          <!-- Dine-in QR Fallback -->
          <div class="w-full pt-gutter-md mt-1 border-t border-ds-outline-variant flex items-center justify-center gap-gutter-xs flex-wrap">
            <span class="font-body text-body-sm text-ds-on-surface-variant">Sedang makan di tempat?</span>
            <button
              type="button"
              @click="goTo('/customer/table')"
              class="font-label text-label-md text-ds-primary inline-flex items-center gap-0.5 hover:underline"
            >
              <span>Pilih / Scan QR Meja</span>
              <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
            </button>
          </div>
        </div>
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
