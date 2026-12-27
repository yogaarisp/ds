<script setup>
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import api from '@/api'
import AuthChoiceSheet from '@/components/customer/AuthChoiceSheet.vue'

const router = useRouter()
const route = useRoute()
const settingsStore = useSettingsStore()
const authStore = useAuthStore()
const cartStore = useCartStore()

async function detectTable(tableCode) {
  if (!tableCode) return
  
  console.log('🔍 CustomerLayout: Detecting table from URL:', tableCode)
  
  // Only proceed if the table code is DIFFERENT from current one
  // or if no table is set yet.
  if (tableCode === cartStore.tableCode) {
    console.log('ℹ️ Table already set to:', tableCode)
    return
  }

  try {
    console.log('📡 Calling API: /tables/code/' + tableCode)
    const res = await api.get(`/tables/code/${tableCode}`)
    console.log('✅ API Response:', res.data)
    
    if (res.data && res.data.id) {
      cartStore.setTable(res.data.code, res.data.name)
      
      // Set expiry 45 minutes from now
      const expiryTime = Date.now() + (45 * 60 * 1000)
      cartStore.setTableExpiry(expiryTime)
      
      console.log('✅ Table session updated:', res.data.name, '(expires in 45 min)')
      console.log('📦 CartStore state:', {
        hasTable: cartStore.hasTable,
        tableCode: cartStore.tableCode,
        tableName: cartStore.tableName
      })
    } else {
      console.warn('⚠️ API returned data but missing id:', res.data)
    }
  } catch (error) {
    console.error('❌ Table not found:', tableCode)
    console.error('Error details:', error.response?.data || error.message)
  }
}

// Watch for table code changes in URL (e.g. scanning a different QR while app is open)
watch(() => route.query.table, (newTableCode) => {
  if (newTableCode) {
    detectTable(newTableCode)
  }
})

let expiryInterval
onMounted(async () => {
  settingsStore.loadSettings()
  authStore.checkAuth()
  
  // Initial Table detection from URL
  await detectTable(route.query.table)

  // Check expiry every 10 seconds
  expiryInterval = setInterval(() => {
    cartStore.checkTableExpiry()
  }, 10000)
})

onUnmounted(() => {
  if (expiryInterval) clearInterval(expiryInterval)
})

const navItems = computed(() => [
  {
    name: 'Beranda',
    path: '/customer/home',
    matchPaths: ['/customer/home'],
    icon: 'home',
  },
  {
    name: 'Menu',
    path: '/customer/menu',
    matchPaths: ['/customer/menu'],
    icon: 'restaurant_menu',
  },
  {
    name: 'Pesanan',
    path: '/customer/order',
    matchPaths: ['/customer/order'],
    icon: 'shopping_bag',
  },
  {
    name: 'Akun',
    path: authStore.isAuthenticated ? '/customer/profil' : '/login',
    matchPaths: ['/customer/profil', '/customer/profile', '/customer/addresses', '/customer/settings', '/customer/language-settings'],
    icon: 'person',
  },
])

const hideBottomNav = computed(() => {
  if (route.path.startsWith('/customer/table')) return true
  return route.path.startsWith('/customer/cart') && cartStore.cart.length > 0
})

const logoError = ref(false)

function isActive(item) {
  return (item.matchPaths || [item.path]).some((p) => route.path.startsWith(p))
}

function showHomeLogo(item) {
  return item.path === '/customer/home' && settingsStore.storeLogo && !logoError.value && isActive(item)
}

function handleNavClick(item) {
  // Check if it's the order page and user is a guest without table
  if (item.path === '/customer/order' && !authStore.isAuthenticated && !cartStore.hasTable) {
    authStore.promptAuthChoice()
    return
  }
  router.push(item.path)
}

const isHolidayMode = computed(() => {
  if (route.query.preview_holiday === '1') return true
  return (
    settingsStore.settings.store_status_mode === 'holiday' ||
    settingsStore.settings.store_is_holiday === true
  )
})

const isStoreClosed = computed(() => {
  if (isHolidayMode.value || route.query.preview_closed === '1') return true
  return settingsStore.settings.store_is_open === false
})

const storeClosedMessage = computed(() => {
  if (isHolidayMode.value) {
    return (
      settingsStore.settings.store_holiday_message ||
      'Outlet sedang libur sementara. Terima kasih atas pengertiannya, sampai jumpa kembali!'
    )
  }
  return (
    settingsStore.settings.store_closed_message ||
    'Maaf, outlet sedang tutup sementara. Kami siap melayani kembali saat jam operasional.'
  )
})

const holidayUntilLabel = computed(() => {
  return (settingsStore.settings.store_holiday_until || '').trim()
})

const operatingHoursLabel = computed(() => {
  if (settingsStore.settings.store_operating_hours_label) {
    return settingsStore.settings.store_operating_hours_label
  }
  const open = settingsStore.settings.store_open_time || '10:00'
  const close = settingsStore.settings.store_close_time || '21:00'
  return `${open} – ${close} WIB`
})

const whatsappStoreLink = computed(() => {
  const raw = (settingsStore.settings.store_phone || '').replace(/\D/g, '')
  if (!raw) return null
  const normalized = raw.startsWith('0') ? `62${raw.slice(1)}` : raw
  const text = encodeURIComponent(`Halo ${settingsStore.storeName}, saya mau tanya info buka/pre-order ya.`)
  return `https://wa.me/${normalized}?text=${text}`
})

const refreshingStoreStatus = ref(false)
async function refreshStoreStatus() {
  refreshingStoreStatus.value = true
  try {
    await settingsStore.loadSettings()
  } finally {
    refreshingStoreStatus.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-ds-surface text-ds-on-surface font-body antialiased pb-28 transition-colors relative">

    <!-- Main App Shell (grayscale + frozen when store is closed) -->
    <div
      class="transition-all duration-300"
      :class="isStoreClosed ? 'grayscale opacity-70 pointer-events-none select-none max-h-screen overflow-hidden' : ''"
      :aria-hidden="isStoreClosed ? 'true' : undefined"
    >
      <!-- Page Content -->
    <router-view v-slot="{ Component }">
      <transition name="fade" mode="out-in">
        <div :key="route.path" class="w-full">
          <component :is="Component" />
        </div>
      </transition>
    </router-view>

    <!-- Bottom Navigation Bar (iOS-style Floating Capsule Dock) -->
    <div
      v-if="!hideBottomNav"
      class="fixed inset-x-0 z-40 max-w-md mx-auto px-page-margin pointer-events-none"
      style="bottom: max(1rem, env(safe-area-inset-bottom));"
    >
      <nav
        aria-label="Navigasi Utama"
        class="pointer-events-auto bg-ds-surface-lowest border border-ds-outline-variant rounded-full p-1.5 shadow-[0_8px_24px_rgba(38,24,20,0.08)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
      >
        <ul class="grid grid-cols-4 items-center gap-1">
          <li v-for="item in navItems" :key="item.name">
            <button
              type="button"
              @click="handleNavClick(item)"
              :aria-current="isActive(item) ? 'page' : undefined"
              :aria-label="item.name"
              class="w-full min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-full transition-colors duration-state-change ease-state-change active:scale-95"
              :class="isActive(item)
                ? 'bg-ds-surface-container text-ds-primary'
                : 'text-ds-on-surface-variant hover:text-ds-primary hover:bg-ds-surface-low'"
            >
              <!-- Dynamic Store Logo for Home when active -->
              <template v-if="showHomeLogo(item)">
                <img
                  :src="settingsStore.storeLogo"
                  @error="logoError = true"
                  class="h-9 w-9 object-contain"
                  alt="Beranda"
                />
              </template>
              <!-- Default Material Symbol Icon + Label -->
              <template v-else>
                <span
                  class="material-symbols-outlined text-headline-md"
                  :class="isActive(item) ? 'ms-filled' : ''"
                  aria-hidden="true"
                >{{ item.icon }}</span>
                <span class="font-label text-label-sm leading-tight">{{ item.name }}</span>
              </template>
            </button>
          </li>
        </ul>
      </nav>
    </div>

    <!-- Warm iOS Bottom Sheet for Guest Auth Choice -->
    <AuthChoiceSheet />
    </div>

    <!-- iOS-Style Frosted Glass Freeze Overlay When Store Is Closed -->
    <transition name="fade">
      <div
        v-if="isStoreClosed"
        role="dialog"
        aria-modal="true"
        aria-label="Outlet Sedang Tutup"
        class="fixed inset-0 z-[100] flex items-center justify-center p-5 bg-stone-950/35 backdrop-blur-md"
      >
        <div
          class="w-full max-w-sm rounded-[28px] bg-white/85 dark:bg-stone-900/85 backdrop-blur-2xl border border-white/60 dark:border-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.24)] p-7 text-center flex flex-col items-center gap-4"
        >
          <!-- iOS Status Pill -->
          <span
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-label tracking-wide uppercase border"
            :class="isHolidayMode
              ? 'bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border-amber-500/25'
              : 'bg-rose-500/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border-rose-500/20'"
          >
            <span
              class="w-1.5 h-1.5 rounded-full animate-pulse"
              :class="isHolidayMode ? 'bg-amber-500' : 'bg-rose-500'"
            ></span>
            {{ isHolidayMode ? 'Sedang Libur' : 'Outlet Sedang Tutup' }}
          </span>

          <!-- Frosted Logo / Icon -->
          <div
            class="w-16 h-16 rounded-2xl bg-ds-surface-lowest/90 dark:bg-stone-800/90 border border-ds-outline-variant/60 shadow-sm flex items-center justify-center overflow-hidden p-2"
          >
            <img
              v-if="settingsStore.storeLogo && !logoError"
              :src="settingsStore.storeLogo"
              @error="logoError = true"
              :alt="settingsStore.storeName"
              class="w-full h-full object-contain"
            />
            <span v-else class="material-symbols-outlined text-3xl text-ds-primary" aria-hidden="true">
              {{ isHolidayMode ? 'beach_access' : 'bedtime' }}
            </span>
          </div>

          <!-- Title & Message -->
          <div class="space-y-1.5">
            <h2 class="font-title text-headline-sm text-ds-on-surface">
              {{ isHolidayMode ? `${settingsStore.storeName} Sedang Libur` : `${settingsStore.storeName} Istirahat Dulu` }}
            </h2>
            <p class="font-body text-body-sm text-ds-on-surface-variant leading-relaxed">
              {{ storeClosedMessage }}
            </p>
          </div>

          <!-- Operating Hours / Reopen Date Frosted Pill -->
          <div
            class="w-full rounded-2xl bg-ds-surface-low/80 dark:bg-stone-800/70 border border-ds-outline-variant/50 px-4 py-3 flex items-center justify-center gap-2 text-ds-on-surface"
          >
            <span class="material-symbols-outlined text-base text-ds-primary" aria-hidden="true">
              {{ isHolidayMode && holidayUntilLabel ? 'event' : 'schedule' }}
            </span>
            <span class="font-label text-label-md">
              <template v-if="isHolidayMode && holidayUntilLabel">
                Buka kembali: {{ holidayUntilLabel }}
              </template>
              <template v-else>
                Jam Buka: {{ operatingHoursLabel }}
              </template>
            </span>
          </div>

          <!-- iOS Actions -->
          <div class="w-full flex flex-col gap-2 pt-1">
            <a
              v-if="whatsappStoreLink"
              :href="whatsappStoreLink"
              target="_blank"
              rel="noopener noreferrer"
              class="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-ds-primary text-ds-on-primary font-label text-label-lg shadow-sm hover:bg-ds-primary-container active:scale-[0.98] transition-all"
            >
              <span class="material-symbols-outlined text-lg" aria-hidden="true">chat</span>
              <span>Chat Admin via WhatsApp</span>
            </a>

            <button
              type="button"
              @click="refreshStoreStatus"
              :disabled="refreshingStoreStatus"
              class="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-ds-on-surface-variant hover:text-ds-on-surface hover:bg-black/5 dark:hover:bg-white/5 font-label text-label-md transition-colors disabled:opacity-50"
            >
              <span
                class="material-symbols-outlined text-base"
                :class="refreshingStoreStatus ? 'animate-spin' : ''"
                aria-hidden="true"
              >refresh</span>
              <span>{{ refreshingStoreStatus ? 'Memeriksa...' : 'Cek Status Toko' }}</span>
            </button>
          </div>
        </div>
      </div>
    </transition>

  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
