<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import CartPreviewModal from '@/components/CartPreviewModal.vue'
import CombinationDetailModal from '@/components/CombinationDetailModal.vue'
import DsButton from '@/components/customer/DsButton.vue'
import DsChip from '@/components/customer/DsChip.vue'
import DsCard from '@/components/customer/DsCard.vue'
import DsMenuCard from '@/components/customer/DsMenuCard.vue'
import DsFloatingCartBar from '@/components/customer/DsFloatingCartBar.vue'
import api, { carouselApi } from '@/api'
import { useRouter, useRoute } from 'vue-router'
import Swal from 'sweetalert2'

const router = useRouter()
const route = useRoute()
const settingsStore = useSettingsStore()
const authStore = useAuthStore()
const cartStore = useCartStore()

// Reactive user state
const user = ref(authStore.user || null)

// Popular packages state with instant session cache hydration
let cachedPopular = []
try {
  const stored = sessionStorage.getItem('ds_cached_popular')
  if (stored) cachedPopular = JSON.parse(stored)
} catch (e) {}

const popularPackages = ref(cachedPopular)
const loadingPopular = ref(cachedPopular.length === 0)

// Carousel State with instant session cache hydration
const currentSlide = ref(0)
const loadingSlides = ref(true)

let cachedSlides = []
try {
  const stored = sessionStorage.getItem('ds_cached_slides')
  if (stored) cachedSlides = JSON.parse(stored)
} catch (e) {}

const carouselSlides = ref(cachedSlides)
if (carouselSlides.value.length > 0) {
  loadingSlides.value = false
}

const slides = computed(() => carouselSlides.value)

let slideInterval

const logoError = ref(false)

function getSlideImageUrl(slide) {
  if (!slide) return ''
  const img = slide.image_url || slide.image
  if (!img) return ''
  if (img.startsWith('http')) return img
  const clean = img.startsWith('/') ? img.substring(1) : img
  if (clean.startsWith('storage/')) return `/${clean}`
  return `/storage/${clean}`
}

// Friendly first name for greeting
const userFirstName = computed(() => {
  if (user.value?.name) {
    return user.value.name.trim().split(' ')[0]
  }
  if (authStore.user?.name) {
    return authStore.user.name.trim().split(' ')[0]
  }
  return ''
})

// Help Modal (WhatsApp & Instagram) - Clean & Minimalist
function openHelpModal() {
  const phone = settingsStore.settings?.store_phone
  const instagram = settingsStore.settings?.store_instagram?.replace('@', '')

  Swal.fire({
    title: 'Bantuan & Kontak',
    html: `
      <div class="flex flex-col gap-2.5 mt-3 text-left">
        ${phone ? `
          <a href="https://wa.me/${phone.replace(/^0/, '62')}" target="_blank" class="flex items-center gap-3 bg-slate-50 hover:bg-slate-100 p-3 rounded-xl border border-slate-200/80 transition-colors">
            <div class="w-9 h-9 bg-slate-900 text-white rounded-lg flex items-center justify-center shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
            </div>
            <div>
              <span class="block font-title text-title-sm text-ds-on-surface">WhatsApp Kasir</span>
              <span class="block font-body text-body-sm text-ds-on-surface-variant">${phone}</span>
            </div>
          </a>
        ` : ''}

        ${instagram ? `
          <a href="https://instagram.com/${instagram}" target="_blank" class="flex items-center gap-3 bg-slate-50 hover:bg-slate-100 p-3 rounded-xl border border-slate-200/80 transition-colors">
            <div class="w-9 h-9 bg-slate-900 text-white rounded-lg flex items-center justify-center shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
            </div>
            <div>
               <span class="block font-title text-title-sm text-ds-on-surface">Instagram Resmi</span>
               <span class="block font-body text-body-sm text-ds-on-surface-variant">@${instagram}</span>
            </div>
          </a>
        ` : ''}

        ${!phone && !instagram ? '<p class="font-body text-body-sm text-ds-on-surface-variant italic py-3 text-center">Kontak outlet belum tersedia.</p>' : ''}
      </div>
    `,
    showConfirmButton: false,
    showCloseButton: true,
    width: '320px',
    customClass: {
      popup: 'rounded-2xl p-0 overflow-hidden',
      title: 'font-title text-title-md text-ds-on-surface pt-5',
      htmlContainer: 'px-5 pb-5 pt-0 m-0',
      closeButton: 'focus:outline-none'
    }
  })
}

// Voucher Modal - Clean & Focused
function openVoucherModal() {
  if (authStore.isAuthenticated) {
    const count = user.value?.coupons_count || 0
    Swal.fire({
      title: 'Voucher Promo',
      html: `
        <div class="text-center py-2">
          <p class="font-body text-body-md text-ds-on-surface-variant mb-3">Tersedia <strong class="text-ds-primary font-semibold">${count} voucher</strong> yang dapat digunakan pada pesananmu.</p>
          <div class="bg-ds-surface-low border border-ds-outline-variant rounded-xl p-3 font-body text-body-sm text-ds-on-surface-variant text-left leading-relaxed">
            💡 <strong>Info Penggunaan:</strong> Pilih menu favorit, lalu pilih voucher saat ringkasan pembayaran di keranjang.
          </div>
        </div>
      `,
      confirmButtonText: 'Buka Daftar Menu',
      confirmButtonColor: '#A73400',
      width: '310px',
      customClass: {
        popup: 'rounded-2xl',
        title: 'font-title text-title-md',
        confirmButton: 'w-full py-2.5 rounded-full font-label text-label-md'
      }
    }).then(res => {
      if (res.isConfirmed) {
        router.push('/customer/menu')
      }
    })
  } else {
    Swal.fire({
      title: 'Voucher & Diskon',
      html: `
        <p class="font-body text-body-md text-ds-on-surface-variant mb-2 leading-relaxed">
          Masuk atau daftar akun untuk klaim voucher potongan harga dan simpan poin dari setiap transaksi.
        </p>
      `,
      showCancelButton: true,
      confirmButtonText: 'Masuk / Daftar',
      cancelButtonText: 'Tutup',
      confirmButtonColor: '#A73400',
      cancelButtonColor: '#64748b',
      width: '310px',
      customClass: {
        popup: 'rounded-2xl',
        title: 'font-title text-title-md',
        confirmButton: 'px-4 py-2 rounded-full font-label text-label-md',
        cancelButton: 'px-4 py-2 rounded-full font-label text-label-md'
      }
    }).then(res => {
      if (res.isConfirmed) {
        authStore.promptAuthChoice()
      }
    })
  }
}

const showCartPreview = ref(false)
const showDetailModal = ref(false)
const selectedCombination = ref(null)

function getPackagePcs(comb) {
  if (!comb) return null
  if (comb.package?.total_quantity) return comb.package.total_quantity
  if (comb.total_quantity) return comb.total_quantity
  if (Array.isArray(comb.items) && comb.items.length > 0) {
    const sum = comb.items.reduce((acc, it) => acc + (parseInt(it.quantity) || 0), 0)
    if (sum > 0) return sum
  }
  const match = `${comb.parent_name || ''} ${comb.name || ''} ${comb.display_name || ''} ${comb.contents || ''}`.match(/\b(\d+)\s*(pcs|buah|biji|x)\b/i)
  if (match) return parseInt(match[1])
  return null
}

function getMenuSubtitle(comb) {
  const pcs = getPackagePcs(comb)
  const parent = (comb?.parent_name || '').trim()
  if (pcs && parent) return `${pcs} pcs · ${parent}`
  if (pcs) return `${pcs} pcs · Kukus hangat`
  if (parent) return parent
  return 'Kukus hangat'
}

const quickCategories = [
  { id: 'mix3', label: 'Mix 3 Varian' },
  { id: 'mix5', label: 'Mix 5 Varian' },
  { id: 'ciraso', label: 'Ciraso' },
  { id: 'paket5', label: 'Paket 5 Pcs' },
  { id: 'satuan', label: 'Paket Satuan' },
]

function openDetail(comb) {
  selectedCombination.value = {
    ...comb,
    package_id: comb.package_id || comb.package?.id,
    package: comb.package
  }
  showDetailModal.value = true
}

function handleAddToCartFromModal(item) {
  const pcs = item.pcs || getPackagePcs(item)
  cartStore.addItem({
    type: 'package',
    id: selectedCombination.value.package_id,
    package_combination_id: item.id,
    name: item.name, 
    price: item.price,
    image: item.display_image || item.image,
    quantity: item.quantity,
    is_frozen: item.is_frozen,
    pcs: pcs,
    total_quantity: pcs
  })
  showDetailModal.value = false
  selectedCombination.value = null
}

function goToCheckout() {
  showCartPreview.value = false
  router.push('/customer/cart')
}

// Quick Add to Cart
function addPackageToCart(comb, event) {
  if (event) event.stopPropagation()

  const pcs = getPackagePcs(comb)
  const baseName = comb.display_name || comb.name
  const hasPcsInName = /\b\d+\s*(pcs|buah|biji)\b/i.test(baseName)
  const formattedName = (!hasPcsInName && pcs) ? `${baseName} (${pcs} pcs)` : baseName

  cartStore.addItem({
    type: 'package',
    id: comb.package_id,
    package_combination_id: comb.id,
    name: formattedName,
    price: comb.final_price || comb.base_price,
    image: comb.display_image,
    quantity: 1,
    is_frozen: 0,
    pcs: pcs,
    total_quantity: pcs
  })
}

// Table Management
function changeTable() {
  const hasItems = cartStore.cart.length > 0
  Swal.fire({
    title: 'Ganti Meja?',
    text: hasItems 
      ? `Ada ${cartStore.cart.length} item di keranjang. Keranjang tetap tersimpan.` 
      : 'Sesi meja saat ini akan dilepas.',
    showCancelButton: true,
    confirmButtonText: 'Ya, Ganti',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#A73400',
    cancelButtonColor: '#64748b',
    width: '300px',
    customClass: {
      popup: 'rounded-2xl',
      title: 'font-title text-title-md',
      confirmButton: 'px-4 py-2 rounded-full font-label text-label-md',
      cancelButton: 'px-4 py-2 rounded-full font-label text-label-md'
    }
  }).then((result) => {
    if (result.isConfirmed) {
      cartStore.clearTable()
      Swal.fire({
        icon: 'success',
        title: 'Meja Direset',
        text: 'Silakan scan QR meja baru',
        timer: 1600,
        showConfirmButton: false,
        width: '280px',
        customClass: { popup: 'rounded-2xl', title: 'font-title text-title-md' }
      })
    }
  })
}

// Table info for guest
function promptManualTable() {
  Swal.fire({
    title: 'Makan di Tempat',
    html: `
      <div class="text-left font-body text-body-md text-ds-on-surface-variant space-y-2">
        <p>Silakan <strong>scan kode QR</strong> di meja untuk menghubungkan pesanan langsung.</p>
        <p class="text-slate-400">Atau kamu bisa memilih menu terlebih dahulu sekarang.</p>
      </div>
    `,
    confirmButtonText: 'Pilih Menu',
    confirmButtonColor: '#A73400',
    width: '300px',
    customClass: {
      popup: 'rounded-2xl',
      title: 'font-title text-title-md',
      confirmButton: 'w-full py-2.5 rounded-full font-label text-label-md'
    }
  }).then(res => {
    if (res.isConfirmed) {
      router.push('/customer/menu')
    }
  })
}

function startCarousel() {
  if (slideInterval) clearInterval(slideInterval)
  slideInterval = setInterval(() => {
    if (slides.value.length > 1) {
      currentSlide.value = (currentSlide.value + 1) % slides.value.length
    }
  }, 5000)
}

function stopCarousel() {
  if (slideInterval) clearInterval(slideInterval)
}

function formatCurrency(value) {
  const num = Math.round(Number(value) || 0)
  return 'Rp' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

onMounted(async () => {
  settingsStore.loadSettings()

  // Handle table parameter from QR code
  const tableParam = route.query.table
  if (tableParam) {
    try {
      const response = await api.get(`/tables/code/${tableParam}`)
      if (response.data) {
        cartStore.setTable(response.data.code, response.data.name)
        const expiryTime = Date.now() + (45 * 60 * 1000)
        cartStore.setTableExpiry(expiryTime)
      }
    } catch (error) {
      console.error('Failed to load table from QR:', error)
    }
  }

  // Load user
  if (authStore.user) {
    user.value = authStore.user
  } else {
    const userData = localStorage.getItem('user')
    if (userData) {
      user.value = JSON.parse(userData)
    }
  }

  if (authStore.token) {
    authStore.fetchUser().then(updatedUser => {
      if (updatedUser) {
        user.value = updatedUser
      }
    })
  }

  // Fetch carousel slides
  try {
    const res = await carouselApi.getActive()
    if (res.data) {
      carouselSlides.value = res.data
      sessionStorage.setItem('ds_cached_slides', JSON.stringify(res.data))
    }
  } catch (err) {
    console.log('Error fetching carousel slides:', err)
  } finally {
    loadingSlides.value = false
  }

  // Fetch popular packages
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

  startCarousel()
})

onUnmounted(() => {
  stopCarousel()
})
</script>

<template>
  <div class="min-h-screen max-w-md mx-auto bg-ds-surface text-ds-on-surface font-body flex flex-col ds-motion transition-colors">

    <!-- ══════════════════════════════════════════
         1. TOP HEADER (Solid Surface + Hairline)
    ══════════════════════════════════════════ -->
    <header class="sticky top-0 z-20 bg-ds-surface border-b border-ds-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
      <div class="flex items-center gap-gutter-md min-w-0">
        <div
          v-if="settingsStore.storeLogo && !logoError"
          class="w-10 h-10 rounded-ds-md bg-ds-surface-lowest border border-ds-outline-variant flex items-center justify-center overflow-hidden p-1 shrink-0"
        >
          <img
            :src="settingsStore.storeLogo"
            @error="logoError = true"
            class="w-full h-full object-contain"
            :alt="settingsStore.storeName"
          />
        </div>
        <div
          v-else
          class="w-10 h-10 rounded-ds-md bg-ds-primary flex items-center justify-center shrink-0"
        >
          <span class="material-symbols-outlined ms-filled text-ds-on-primary text-headline-md" aria-hidden="true">ramen_dining</span>
        </div>

        <div class="min-w-0">
          <p class="font-label text-label-sm text-ds-primary tracking-wider uppercase truncate">
            {{ settingsStore.storeName }}
          </p>
          <h1 class="font-title text-title-md text-ds-on-surface truncate leading-tight">
            <template v-if="authStore.isAuthenticated">
              Hai, {{ userFirstName || 'Pelanggan' }}
            </template>
            <template v-else-if="cartStore.hasTable">
              {{ cartStore.tableName }}
            </template>
            <template v-else>
              Hangat dari kukusan
            </template>
          </h1>
        </div>
      </div>

      <div class="flex items-center gap-gutter-sm shrink-0">
        <DsButton
          variant="icon"
          size="sm"
          aria-label="Bantuan pesanan"
          @click="openHelpModal"
        >
          <span class="material-symbols-outlined text-title-md" aria-hidden="true">help_outline</span>
        </DsButton>

        <DsButton
          v-if="!authStore.isAuthenticated"
          variant="secondary"
          size="sm"
          to="/customer/login"
        >
          <span>Masuk</span>
        </DsButton>

        <DsButton
          v-else
          variant="tonal"
          size="sm"
          to="/customer/profil"
          aria-label="Poin member"
        >
          <span class="material-symbols-outlined ms-filled text-title-sm" aria-hidden="true">star</span>
          <span class="tabular-nums">{{ user?.points ?? authStore.user?.points ?? 0 }}</span>
        </DsButton>
      </div>
    </header>

    <!-- ══════════════════════════════════════════
         MAIN CONTENT
    ══════════════════════════════════════════ -->
    <main class="flex-1 px-page-margin pt-gutter-lg pb-6 flex flex-col gap-section">

      <!-- 2. Dine-in / Takeaway Mode Bar -->
      <section aria-label="Mode Pemesanan">
        <!-- CASE A: TABLE ACTIVE (Dine-in selected) -->
        <DsCard
          v-if="cartStore.hasTable"
          variant="interactive"
          radius="lg"
          padding="md"
          class="!rounded-[20px] flex items-center justify-between gap-gutter-md cursor-pointer"
          role="button"
          tabindex="0"
          @click="router.push('/customer/table')"
          @keydown.enter="router.push('/customer/table')"
        >
          <div class="flex items-center gap-gutter-md min-w-0">
            <div class="w-9 h-9 rounded-ds bg-ds-surface-lowest border border-ds-outline-variant flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-ds-primary text-title-md" aria-hidden="true">table_restaurant</span>
            </div>
            <div class="min-w-0">
              <p class="font-title text-title-sm text-ds-on-surface truncate">
                Dine-in · {{ cartStore.tableName }}
              </p>
              <p class="font-body text-body-sm text-ds-on-surface-variant truncate">
                Pesanan diantar langsung ke meja
              </p>
            </div>
          </div>

          <DsButton variant="primary" size="sm" @click.stop="router.push('/customer/table')">
            <span class="material-symbols-outlined text-body-md" aria-hidden="true">sync</span>
            <span>Ganti Meja</span>
          </DsButton>
        </DsCard>

        <!-- CASE B: NO TABLE YET -->
        <DsCard
          v-else
          variant="interactive"
          radius="lg"
          padding="md"
          class="!rounded-[20px] flex items-center justify-between gap-gutter-md cursor-pointer"
          role="button"
          tabindex="0"
          @click="router.push('/customer/table')"
          @keydown.enter="router.push('/customer/table')"
        >
          <div class="flex items-center gap-gutter-md min-w-0">
            <div class="w-9 h-9 rounded-ds bg-ds-surface-lowest border border-ds-outline-variant flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-ds-primary text-title-md" aria-hidden="true">table_restaurant</span>
            </div>
            <div class="min-w-0">
              <p class="font-title text-title-sm text-ds-on-surface truncate">
                Dine-in · Belum pilih meja
              </p>
              <p class="font-body text-body-sm text-ds-on-surface-variant">
                Scan QR meja atau ganti ke Takeaway
              </p>
            </div>
          </div>

          <DsButton variant="primary" size="sm" @click.stop="router.push('/customer/table')">
            <span class="material-symbols-outlined text-body-md" aria-hidden="true">qr_code_scanner</span>
            <span>Pilih Meja</span>
          </DsButton>
        </DsCard>
      </section>

      <!-- 3. Hero Promo Banner / Carousel -->
      <section aria-label="Promo Unggulan">
        <!-- Skeleton Loading -->
        <div
          v-if="loadingSlides && slides.length === 0"
          class="h-48 w-full rounded-[20px] bg-ds-surface-high border border-ds-outline-variant animate-pulse flex items-center justify-center"
        >
          <span class="font-body text-body-sm text-ds-on-surface-variant">Memuat promo...</span>
        </div>

        <!-- Real Slides from Database -->
        <div
          v-else-if="slides.length > 0"
          class="relative h-48 w-full rounded-[20px] overflow-hidden border border-ds-outline-variant bg-ds-inverse-surface"
        >
          <div
            v-for="(slide, index) in slides"
            :key="slide.id || index"
            class="absolute inset-0 transition-opacity duration-500 ease-in-out"
            :class="index === currentSlide ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'"
          >
            <img
              :src="getSlideImageUrl(slide)"
              :alt="slide.title || 'Promo Dimsum Sarang'"
              class="w-full h-full object-cover block"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-ds-inverse-surface via-ds-inverse-surface/65 to-transparent"></div>

            <div class="absolute inset-x-0 bottom-0 p-gutter-lg flex items-end justify-between gap-gutter-md z-20">
              <div class="flex flex-col gap-gutter-xs min-w-0">
                <span
                  v-if="slide.period_text"
                  class="inline-flex w-fit items-center px-gutter-sm py-gutter-xs rounded-full bg-ds-primary-container text-ds-on-primary-container font-label text-label-md"
                >
                  {{ slide.period_text }}
                </span>
                <h2 class="font-display text-display-lg-mobile text-ds-inverse-on-surface leading-tight line-clamp-2">
                  {{ slide.title }}
                </h2>
                <p
                  v-if="slide.subtitle"
                  class="font-body text-body-sm text-ds-inverse-on-surface/90 line-clamp-1"
                >
                  {{ slide.subtitle }}
                </p>
              </div>

              <DsButton variant="primary" size="md" to="/customer/menu">
                <span>Pesan</span>
              </DsButton>
            </div>
          </div>

          <!-- Slide Indicator Dots -->
          <div v-if="slides.length > 1" class="absolute top-3 right-3 flex items-center gap-1.5 z-20">
            <button
              v-for="(slide, index) in slides"
              :key="'dot-' + index"
              type="button"
              :aria-label="'Slide ' + (index + 1)"
              @click="currentSlide = index"
              class="h-1.5 rounded-full transition-all duration-200"
              :class="index === currentSlide ? 'w-5 bg-ds-inverse-on-surface' : 'w-1.5 bg-ds-inverse-on-surface/50'"
            ></button>
          </div>
        </div>

        <!-- Fallback Promo Banner (if no active slides in DB) -->
        <div
          v-else
          class="relative h-44 rounded-[20px] overflow-hidden border border-ds-outline-variant bg-ds-inverse-surface p-gutter-lg flex items-end justify-between gap-gutter-md"
        >
          <div class="flex flex-col gap-gutter-xs min-w-0">
            <span class="inline-flex w-fit items-center px-gutter-sm py-gutter-xs rounded-full bg-ds-primary-container text-ds-on-primary-container font-label text-label-md">
              Menu Favorit · Hangat
            </span>
            <h2 class="font-display text-display-lg-mobile text-ds-inverse-on-surface leading-tight">
              Paket Kukus Komplit
            </h2>
            <p class="font-body text-body-sm text-ds-inverse-on-surface/90">
              Mix varian hangat + chili oil spesial.
            </p>
          </div>
          <DsButton variant="primary" size="md" to="/customer/menu">
            <span>Pesan</span>
          </DsButton>
        </div>
      </section>

      <!-- 4. Quick Category & Promo Chips -->
      <section aria-label="Kategori Cepat" class="-mx-page-margin">
        <div class="flex items-center gap-gutter-sm overflow-x-auto no-scrollbar px-page-margin py-gutter-xs">
          <DsChip
            variant="with-icon"
            icon="confirmation_number"
            to="/customer/voucher"
          >
            <span>Voucher</span>
            <span
              v-if="authStore.isAuthenticated && (user?.coupons_count ?? authStore.user?.coupons_count ?? 0) > 0"
              class="tabular-nums"
            >
              ({{ user?.coupons_count ?? authStore.user?.coupons_count }})
            </span>
          </DsChip>

          <DsChip
            v-for="cat in quickCategories"
            :key="cat.id"
            variant="action"
            :to="{ path: '/customer/menu', query: { category: cat.id } }"
          >
            <span>{{ cat.label }}</span>
          </DsChip>
        </div>
      </section>

      <!-- 5. Menu Terlaris 2-Column Grid -->
      <section aria-label="Menu Terlaris" class="flex flex-col gap-gutter-md">
        <div class="flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 class="font-title text-headline-md text-ds-on-surface leading-tight">Menu Terlaris</h2>
            <p class="font-body text-body-sm text-ds-on-surface-variant">Pilihan favorit pelanggan hari ini</p>
          </div>
          <router-link
            to="/customer/menu"
            class="font-label text-label-md text-ds-primary inline-flex items-center gap-gutter-xs shrink-0 hover:underline"
          >
            <span>Lihat Semua</span>
            <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
          </router-link>
        </div>

        <!-- Skeleton Grid -->
        <div v-if="loadingPopular" class="grid grid-cols-2 gap-3">
          <div
            v-for="i in 4"
            :key="'skel-' + i"
            class="bg-ds-surface-lowest rounded-[20px] border border-ds-outline-variant overflow-hidden animate-pulse"
          >
            <div class="h-28 bg-ds-surface-high"></div>
            <div class="p-gutter-md flex flex-col gap-2">
              <div class="h-3.5 bg-ds-surface-high rounded w-3/4"></div>
              <div class="h-3 bg-ds-surface-container rounded w-1/2"></div>
              <div class="flex items-center justify-between pt-2">
                <div class="h-4 bg-ds-surface-high rounded w-16"></div>
                <div class="w-8 h-8 rounded-full bg-ds-surface-container"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Popular Items Grid -->
        <div v-else-if="popularPackages.length > 0" class="grid grid-cols-2 gap-3 items-stretch">
          <DsMenuCard
            v-for="(comb, idx) in popularPackages"
            :key="comb.id"
            :image="comb.display_image"
            :title="comb.display_name"
            :subtitle="getMenuSubtitle(comb)"
            :price-text="formatCurrency(comb.final_price || comb.base_price)"
            :badge="idx === 0 ? 'Terlaris' : ''"
            :add-button-id="'popular-add-btn-' + comb.id"
            :add-aria-label="'Tambah ' + comb.display_name"
            @select="openDetail(comb)"
            @add="addPackageToCart(comb, $event)"
          />
        </div>

        <!-- Empty State -->
        <DsCard v-else variant="low" radius="lg" padding="lg" class="text-center">
          <p class="font-body text-body-sm text-ds-on-surface-variant">
            Belum ada menu terlaris saat ini.
          </p>
        </DsCard>
      </section>

      <!-- 6. Compact Member Perk Strip -->
      <section aria-label="Member Outlet">
        <!-- CASE 1: LOGGED IN MEMBER -->
        <DsCard
          v-if="authStore.isAuthenticated"
          variant="low"
          radius="lg"
          padding="md"
          class="!rounded-[20px] flex flex-col gap-gutter-md"
        >
          <div class="flex items-center justify-between gap-gutter-md">
            <div class="flex items-center gap-gutter-md min-w-0">
              <div class="w-9 h-9 rounded-full bg-ds-surface-high flex items-center justify-center shrink-0">
                <span class="material-symbols-outlined ms-filled text-ds-primary text-title-md" aria-hidden="true">loyalty</span>
              </div>
              <div class="min-w-0">
                <p class="font-title text-title-sm text-ds-on-surface truncate">
                  Member {{ user?.name || authStore.user?.name || 'Setia' }}
                </p>
                <p class="font-body text-body-sm text-ds-on-surface-variant tabular-nums">
                  {{ user?.points ?? authStore.user?.points ?? 0 }} poin · {{ user?.coupons_count ?? authStore.user?.coupons_count ?? 0 }} voucher
                </p>
              </div>
            </div>

            <DsButton variant="secondary" size="sm" to="/customer/voucher">
              <span>Voucher</span>
            </DsButton>
          </div>

          <div class="pt-gutter-sm border-t border-ds-outline-variant/60 flex items-center justify-between">
            <router-link
              to="/customer/order"
              class="font-label text-label-md text-ds-primary inline-flex items-center gap-gutter-xs hover:underline"
            >
              <span>Riwayat Pesanan</span>
              <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
            </router-link>
            <router-link
              to="/customer/settings"
              class="font-body text-body-sm text-ds-on-surface-variant hover:text-ds-primary"
            >
              Pengaturan
            </router-link>
          </div>
        </DsCard>

        <!-- CASE 2: GUEST STRIP -->
        <DsCard
          v-else
          variant="low"
          radius="md"
          padding="md"
          class="flex items-center justify-between gap-gutter-md"
        >
          <div class="flex items-center gap-gutter-md min-w-0">
            <div class="w-9 h-9 rounded-full bg-ds-surface-high flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-ds-primary text-title-md" aria-hidden="true">loyalty</span>
            </div>
            <div class="min-w-0">
              <p class="font-title text-title-sm text-ds-on-surface truncate">Gabung Member Sarang</p>
              <p class="font-body text-body-sm text-ds-on-surface-variant truncate">Kumpulkan poin &amp; klaim voucher</p>
            </div>
          </div>

          <DsButton variant="secondary" size="sm" to="/customer/register">
            <span>Daftar</span>
          </DsButton>
        </DsCard>
      </section>

    </main>

    <!-- Combination Detail Modal -->
    <CombinationDetailModal
      v-if="showDetailModal && selectedCombination"
      :show="showDetailModal"
      :combination="selectedCombination"
      @close="showDetailModal = false; selectedCombination = null"
      @add-to-cart="handleAddToCartFromModal"
    />

    <!-- Cart Preview Modal -->
    <CartPreviewModal
      :show="showCartPreview"
      @close="showCartPreview = false"
    />

    <!-- Floating Mini Cart Summary -->
    <DsFloatingCartBar
      v-if="!showDetailModal"
      :total-items="cartStore.totalItems"
      :formatted-total="formatCurrency(cartStore.subtotal)"
      @preview="showCartPreview = !showCartPreview"
      @checkout="goToCheckout"
    />
  </div>
</template>

<style scoped>
.hide-scrollbar::-webkit-scrollbar {
  display: none;
}
.hide-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

/* Slide Up Animation */
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
  opacity: 0;
}
</style>
