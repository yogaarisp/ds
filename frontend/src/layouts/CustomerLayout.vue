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
</script>

<template>
  <div class="min-h-screen bg-ds-surface text-ds-on-surface font-body antialiased pb-28 transition-colors">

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
