<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import api, { carouselApi } from '@/api'
import LazyImage from '@/components/LazyImage.vue'
import DsButton from '@/components/customer/DsButton.vue'
import DsCard from '@/components/customer/DsCard.vue'

const router = useRouter()
const authStore = useAuthStore()

const user = ref(authStore.user || null)
const promoCode = ref('')
const promoFeedback = ref('')
const promoFeedbackType = ref('info') // 'info' | 'warning'

let cachedSlides = []
try {
  const stored = sessionStorage.getItem('ds_cached_slides')
  if (stored) cachedSlides = JSON.parse(stored)
} catch (_) {}

let cachedPopular = []
try {
  const stored = sessionStorage.getItem('ds_cached_popular')
  if (stored) cachedPopular = JSON.parse(stored)
} catch (_) {}

const promoSlides = ref(cachedSlides)
const loadingSlides = ref(cachedSlides.length === 0)
const popularPackages = ref(cachedPopular)
const loadingPopular = ref(cachedPopular.length === 0)

const couponsCount = computed(() => user.value?.coupons_count ?? authStore.user?.coupons_count ?? 0)
const pointsCount = computed(() => user.value?.points ?? authStore.user?.points ?? 0)

onMounted(async () => {
  if (authStore.user) {
    user.value = authStore.user
  } else {
    try {
      const saved = localStorage.getItem('user')
      if (saved) user.value = JSON.parse(saved)
    } catch (_) {}
  }

  if (authStore.token) {
    authStore.fetchUser().then(updated => {
      if (updated) user.value = updated
    })
  }

  try {
    const res = await carouselApi.getActive()
    if (res.data) {
      promoSlides.value = res.data
      sessionStorage.setItem('ds_cached_slides', JSON.stringify(res.data))
    }
  } catch (err) {
    console.error('Failed to fetch promo slides:', err)
  } finally {
    loadingSlides.value = false
  }

  try {
    const res = await api.get('/packages/popular')
    if (res.data) {
      popularPackages.value = res.data
      sessionStorage.setItem('ds_cached_popular', JSON.stringify(res.data))
    }
  } catch (err) {
    console.error('Failed to fetch popular packages:', err)
  } finally {
    loadingPopular.value = false
  }
})

function getSlideImageUrl(slide) {
  if (!slide) return ''
  const img = slide.image_url || slide.image
  if (!img) return ''
  if (img.startsWith('http')) return img
  const clean = img.startsWith('/') ? img.substring(1) : img
  if (clean.startsWith('storage/')) return `/${clean}`
  return `/storage/${clean}`
}

function formatCurrency(value) {
  const num = Math.round(Number(value) || 0)
  return 'Rp' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function applyPromoCode() {
  const clean = promoCode.value.trim().toUpperCase()
  promoCode.value = clean
  if (!clean) {
    promoFeedbackType.value = 'warning'
    promoFeedback.value = 'Masukkan kode promo terlebih dahulu.'
    return
  }

  if (!authStore.isAuthenticated) {
    promoFeedbackType.value = 'warning'
    promoFeedback.value = 'Silakan masuk atau daftar akun member untuk menukarkan kode promo.'
    return
  }

  promoFeedbackType.value = 'info'
  promoFeedback.value = `Kode "${clean}" dicatat. Tunjukkan kode ini ke kasir atau gunakan saat konfirmasi pembayaran di outlet.`
}

function goBack() {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/customer/home')
  }
}
</script>

<template>
  <div class="min-h-screen max-w-md mx-auto bg-ds-surface text-ds-on-surface font-body flex flex-col ds-motion transition-colors">

    <!-- Contextual Sticky Header -->
    <header class="sticky top-0 z-20 bg-ds-surface border-b border-ds-outline-variant px-page-margin py-gutter-md flex items-center gap-gutter-md">
      <DsButton variant="icon" size="sm" aria-label="Kembali" @click="goBack">
        <span class="material-symbols-outlined text-title-md text-ds-on-surface" aria-hidden="true">arrow_back</span>
      </DsButton>
      <h1 class="font-title text-title-md text-ds-on-surface truncate">Voucher &amp; Promo</h1>
    </header>

    <!-- Main Content -->
    <main class="flex-1 px-page-margin pt-gutter-lg pb-6 flex flex-col gap-section">

      <!-- 1. Promo Code Input -->
      <section aria-label="Masukkan Kode Promo" class="flex flex-col gap-gutter-sm">
        <label for="promo-input" class="font-title text-title-sm text-ds-on-surface">
          Punya kode promo?
        </label>
        <form @submit.prevent="applyPromoCode" class="flex items-center gap-gutter-sm">
          <input
            id="promo-input"
            v-model="promoCode"
            type="text"
            placeholder="Contoh: SARANG5K"
            class="ds-input flex-1 min-w-0 rounded-full bg-ds-surface-lowest border border-ds-outline-variant px-gutter-lg py-gutter-sm font-mono text-mono-sm text-ds-on-surface placeholder:text-ds-on-surface-variant/70 focus:outline-none focus:border-ds-primary focus:ring-1 focus:ring-ds-primary uppercase"
          />
          <DsButton type="submit" variant="primary" size="md">
            <span>Gunakan</span>
          </DsButton>
        </form>
        <p
          v-if="promoFeedback"
          class="font-body text-body-sm"
          :class="promoFeedbackType === 'warning' ? 'text-ds-error' : 'text-ds-primary'"
        >
          {{ promoFeedback }}
        </p>
      </section>

      <!-- 2. Member Voucher Status -->
      <section aria-label="Voucher Akun" class="flex flex-col gap-gutter-md">
        <div class="flex items-center justify-between gap-gutter-sm">
          <h2 class="font-title text-title-md text-ds-on-surface">Voucher Saya</h2>
          <span
            v-if="authStore.isAuthenticated"
            class="font-label text-label-md text-ds-on-surface-variant tabular-nums"
          >
            {{ couponsCount }} voucher
          </span>
        </div>

        <!-- Logged-in Member Card -->
        <DsCard
          v-if="authStore.isAuthenticated"
          variant="elevated"
          radius="lg"
          padding="md"
          class="flex flex-col gap-gutter-md"
        >
          <div class="flex items-start gap-gutter-md">
            <div class="w-10 h-10 rounded-ds bg-ds-surface-container flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-ds-primary text-title-md" aria-hidden="true">confirmation_number</span>
            </div>
            <div class="flex flex-col gap-gutter-xs min-w-0">
              <h3 class="font-title text-title-sm text-ds-on-surface tabular-nums">
                {{ couponsCount }} Voucher Aktif · {{ pointsCount }} Poin
              </h3>
              <p class="font-body text-body-sm text-ds-on-surface-variant">
                {{ couponsCount > 0
                  ? 'Kamu memiliki voucher yang dapat digunakan untuk pesanan di outlet.'
                  : 'Kumpulkan poin dari setiap transaksi untuk mendapatkan voucher potongan harga.' }}
              </p>
            </div>
          </div>

          <div class="pt-gutter-sm border-t border-ds-outline-variant flex items-center justify-between gap-gutter-sm">
            <span class="font-mono text-mono-sm text-ds-on-surface-variant bg-ds-surface-low px-gutter-sm py-gutter-xs rounded-ds-sm border border-ds-outline-variant">
              MEMBER #{{ user?.id || authStore.user?.id || '-' }}
            </span>
            <DsButton variant="tonal" size="sm" to="/customer/menu">
              <span>Pesan Sekarang</span>
            </DsButton>
          </div>
        </DsCard>

        <!-- Guest Prompt Card -->
        <DsCard
          v-else
          variant="low"
          radius="lg"
          padding="md"
          class="flex flex-col gap-gutter-md"
        >
          <div class="flex items-start gap-gutter-md">
            <div class="w-10 h-10 rounded-full bg-ds-surface-high flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-ds-primary text-title-md" aria-hidden="true">loyalty</span>
            </div>
            <div class="flex flex-col gap-gutter-xs min-w-0">
              <h3 class="font-title text-title-sm text-ds-on-surface">Gabung Member Sarang</h3>
              <p class="font-body text-body-sm text-ds-on-surface-variant">
                Masuk atau daftar akun untuk klaim voucher potongan harga dan simpan poin di setiap pesanan.
              </p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-gutter-sm">
            <DsButton variant="primary" size="sm" to="/customer/register">
              <span>Daftar</span>
            </DsButton>
            <DsButton variant="secondary" size="sm" to="/customer/login">
              <span>Masuk</span>
            </DsButton>
          </div>
        </DsCard>
      </section>

      <!-- 3. Active Promo Banners from Database -->
      <section v-if="loadingSlides || promoSlides.length > 0" aria-label="Promo Berlangsung" class="flex flex-col gap-gutter-md">
        <div class="flex items-center justify-between gap-gutter-sm">
          <h2 class="font-title text-title-md text-ds-on-surface">Promo Berlangsung</h2>
          <span v-if="promoSlides.length > 0" class="font-label text-label-md text-ds-on-surface-variant tabular-nums">
            {{ promoSlides.length }} promo
          </span>
        </div>

        <div v-if="loadingSlides" class="flex flex-col gap-gutter-md">
          <div v-for="i in 2" :key="i" class="h-28 rounded-ds-lg bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
        </div>

        <div v-else class="flex flex-col gap-gutter-md">
          <article
            v-for="slide in promoSlides"
            :key="slide.id"
            class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant p-gutter-md flex flex-col gap-gutter-md"
          >
            <div class="flex items-start gap-gutter-md">
              <div class="w-20 h-20 rounded-ds overflow-hidden shrink-0 bg-ds-surface-low border border-ds-outline-variant">
                <img
                  v-if="getSlideImageUrl(slide)"
                  :src="getSlideImageUrl(slide)"
                  :alt="slide.title || 'Promo Dimsum Sarang'"
                  class="w-full h-full object-cover block"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-ds-primary">
                  <span class="material-symbols-outlined text-[24px]" aria-hidden="true">local_offer</span>
                </div>
              </div>

              <div class="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                <h3 class="font-title text-title-sm text-ds-on-surface leading-snug">
                  {{ slide.title }}
                </h3>
                <p v-if="slide.subtitle" class="font-body text-body-sm text-ds-on-surface-variant line-clamp-2">
                  {{ slide.subtitle }}
                </p>
              </div>
            </div>

            <div class="pt-gutter-sm border-t border-ds-outline-variant flex items-center justify-between gap-gutter-sm">
              <span class="font-mono text-mono-sm text-ds-on-surface-variant bg-ds-surface-low px-gutter-sm py-gutter-xs rounded-ds-sm border border-ds-outline-variant truncate">
                {{ slide.period_text || 'Promo Outlet' }}
              </span>
              <router-link
                to="/customer/menu"
                class="shrink-0 font-label text-label-md text-ds-primary inline-flex items-center gap-gutter-xs hover:underline"
              >
                <span>Lihat Menu</span>
                <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
              </router-link>
            </div>
          </article>
        </div>
      </section>

      <!-- 4. Promo Paket Spesial (from popular packages API) -->
      <section aria-label="Promo Paket Spesial" class="flex flex-col gap-gutter-md">
        <h2 class="font-title text-title-md text-ds-on-surface">Promo Paket Spesial</h2>

        <div v-if="loadingPopular" class="flex flex-col gap-gutter-md">
          <div class="h-24 rounded-ds-lg bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
        </div>

        <div v-else-if="popularPackages.length > 0" class="flex flex-col gap-gutter-sm">
          <article
            v-for="pkg in popularPackages.slice(0, 3)"
            :key="pkg.id"
            class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant p-gutter-md flex items-center gap-gutter-md"
          >
            <div class="w-20 h-20 rounded-ds overflow-hidden shrink-0 bg-ds-surface-low border border-ds-outline-variant">
              <LazyImage
                v-if="pkg.display_image"
                :src="pkg.display_image"
                :alt="pkg.display_name"
                class="w-full h-full object-cover block"
              />
              <div v-else class="w-full h-full flex items-center justify-center text-ds-primary/60">
                <span class="material-symbols-outlined text-[24px]" aria-hidden="true">ramen_dining</span>
              </div>
            </div>

            <div class="flex-1 min-w-0 flex flex-col gap-gutter-xs">
              <h3 class="font-title text-title-sm text-ds-on-surface truncate">
                {{ pkg.display_name }}
              </h3>
              <p class="font-body text-body-sm text-ds-on-surface-variant truncate">
                {{ pkg.contents || pkg.parent_name || 'Paket hangat Dimsum Sarang' }}
              </p>
              <div class="flex items-center justify-between gap-gutter-sm pt-0.5">
                <span class="font-label text-label-lg text-ds-primary tabular-nums">
                  {{ formatCurrency(pkg.final_price || pkg.base_price) }}
                </span>
                <router-link
                  to="/customer/menu"
                  class="font-label text-label-md text-ds-primary inline-flex items-center gap-gutter-xs hover:underline shrink-0"
                >
                  <span>Lihat Paket</span>
                  <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
                </router-link>
              </div>
            </div>
          </article>
        </div>

        <DsCard v-else variant="low" radius="lg" padding="md" class="text-center">
          <p class="font-body text-body-sm text-ds-on-surface-variant">
            Belum ada promo paket spesial saat ini.
          </p>
        </DsCard>
      </section>

    </main>
  </div>
</template>
