<script setup>
import { ref, onMounted, computed } from 'vue'
import api from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useRouter } from 'vue-router'
import Swal from 'sweetalert2'
import DsButton from '@/components/customer/DsButton.vue'
import DsChip from '@/components/customer/DsChip.vue'
import DsCard from '@/components/customer/DsCard.vue'

const router = useRouter()
const authStore = useAuthStore()
const settingsStore = useSettingsStore()

const orders = ref([])
const loading = ref(false)
const activeTab = ref('all') // all, pending, completed, cancelled
const guestPhone = ref(localStorage.getItem('guest_phone') || '')
const showPhoneInput = ref(false)
const phoneInputValue = ref('')
const logoError = ref(false)

const tabs = [
  { id: 'all', label: 'Semua' },
  { id: 'pending', label: 'Proses' },
  { id: 'completed', label: 'Selesai' },
  { id: 'cancelled', label: 'Batal' }
]

const user = ref({})

const userFirstName = computed(() => {
  const name = user.value?.name || authStore.user?.name || ''
  return name.trim().split(' ')[0] || ''
})

onMounted(() => {
  settingsStore.loadSettings()

  // Get user
  if (authStore.user) {
    user.value = authStore.user
    fetchOrders()
  } else {
    const userData = localStorage.getItem('user')
    if (userData) {
      user.value = JSON.parse(userData)
      fetchOrders()
    } else {
      // Guest user - check if phone exists
      if (guestPhone.value) {
        fetchGuestOrders(guestPhone.value)
      } else {
        showPhoneInput.value = true
      }
    }
  }
})

async function fetchOrders() {
  if (!user.value.id) return

  loading.value = true
  try {
    const response = await api.get('/transactions', {
      params: {
        customer_id: user.value.id,
        per_page: 50
      }
    })
    orders.value = response.data.data || []
  } catch (error) {
    console.error('Failed to fetch orders:', error)
    orders.value = []
  } finally {
    loading.value = false
  }
}

async function fetchGuestOrders(phone) {
  loading.value = true
  try {
    const response = await api.get('/transactions/guest/by-phone', {
      params: { phone }
    })
    orders.value = response.data.data || []
    guestPhone.value = phone
    localStorage.setItem('guest_phone', phone)
    showPhoneInput.value = false
  } catch (error) {
    console.error('Failed to fetch guest orders:', error)
    orders.value = []
  } finally {
    loading.value = false
  }
}

function handlePhoneSubmit() {
  if (phoneInputValue.value) {
    fetchGuestOrders(phoneInputValue.value)
  }
}

function changePhone() {
  showPhoneInput.value = true
  phoneInputValue.value = ''
  orders.value = []
}

function openHelpModal() {
  const phone = settingsStore.settings?.store_phone
  const instagram = settingsStore.settings?.store_instagram?.replace('@', '')

  Swal.fire({
    title: 'Bantuan & Kontak',
    html: `
      <div class="flex flex-col gap-2.5 mt-3 text-left">
        ${phone ? `
          <a href="https://wa.me/${phone.replace(/^0/, '62')}" target="_blank" class="flex items-center gap-3 bg-[#FFF1ED] hover:bg-[#FFE9E3] p-3 rounded-xl border border-[#E1BFB5] transition-colors">
            <div class="w-9 h-9 bg-[#A73400] text-white rounded-lg flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[18px]">chat</span>
            </div>
            <div>
              <span class="block font-title text-title-sm text-[#261814]">WhatsApp Kasir / Pelayan</span>
              <span class="block font-body text-body-sm text-[#594139]">${phone}</span>
            </div>
          </a>
        ` : ''}

        ${instagram ? `
          <a href="https://instagram.com/${instagram}" target="_blank" class="flex items-center gap-3 bg-[#FFF1ED] hover:bg-[#FFE9E3] p-3 rounded-xl border border-[#E1BFB5] transition-colors">
            <div class="w-9 h-9 bg-[#A73400] text-white rounded-lg flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[18px]">photo_camera</span>
            </div>
            <div>
              <span class="block font-title text-title-sm text-[#261814]">Instagram Resmi</span>
              <span class="block font-body text-body-sm text-[#594139]">@${instagram}</span>
            </div>
          </a>
        ` : ''}

        ${!phone && !instagram ? '<p class="font-body text-body-sm text-[#594139] py-3 text-center">Silakan hubungi kasir atau pelayan terdekat.</p>' : ''}
      </div>
    `,
    showConfirmButton: false,
    showCloseButton: true,
    width: '320px',
    customClass: {
      popup: 'rounded-2xl p-0 overflow-hidden',
      title: 'font-title text-title-md text-[#261814] pt-5',
      htmlContainer: 'px-5 pb-5 pt-0 m-0',
      closeButton: 'focus:outline-none'
    }
  })
}

const activeOrder = computed(() => {
  return orders.value.find(o => o.status === 'pending') || null
})

const filteredOrders = computed(() => {
  if (activeTab.value === 'all') return orders.value
  return orders.value.filter(o => o.status === activeTab.value)
})

const showActiveHighlight = computed(() => {
  return !!activeOrder.value && (activeTab.value === 'all' || activeTab.value === 'pending')
})

const historyOrders = computed(() => {
  if (showActiveHighlight.value && activeOrder.value) {
    return filteredOrders.value.filter(o => o.id !== activeOrder.value.id)
  }
  return filteredOrders.value
})

function formatCurrency(value) {
  const num = Math.round(Number(value) || 0)
  return 'Rp' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function formatDate(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(date)
}

function getItemName(item) {
  return item.product?.name || item.package_combination?.name || item.package?.name || item.name || 'Item'
}

function getOrderSummary(order) {
  const items = order?.items || []
  if (items.length === 0) return 'Pesanan Dimsum Sarang'
  const firstTwo = items.slice(0, 2).map(getItemName)
  const extra = items.length - 2
  return extra > 0 ? `${firstTwo.join(' + ')} +${extra} lainnya` : firstTwo.join(' + ')
}

function getPaymentBadgeLabel(order) {
  const methodName = order?.payment_method?.name || 'Kasir'
  if (order?.payment_status === 'paid' || order?.paid_amount >= order?.total) {
    return `Lunas · ${methodName}`
  }
  return `Diproses · ${methodName}`
}

function getStatusLabel(status) {
  switch (status) {
    case 'pending': return 'Diproses'
    case 'completed': return 'Selesai'
    case 'cancelled': return 'Dibatalkan'
    default: return status
  }
}

function getOrderModeText(order) {
  if (order?.table?.name) return `Dine-in · ${order.table.name}`
  return 'Takeaway'
}
</script>

<template>
  <div class="min-h-screen max-w-md mx-auto bg-ds-surface text-ds-on-surface font-body flex flex-col ds-motion transition-colors">

    <!-- Top Header (Shell parity with Beranda) -->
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
            <template v-if="authStore.isAuthenticated && userFirstName">
              Pesanan {{ userFirstName }}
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

    <!-- Main Content -->
    <main class="flex-1 px-page-margin pt-gutter-lg pb-6 flex flex-col gap-section">

      <!-- Guest Phone Strip (when phone saved) -->
      <div
        v-if="!authStore.isAuthenticated && guestPhone && !showPhoneInput"
        class="bg-ds-surface-low border border-ds-outline-variant rounded-ds-md px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
      >
        <div class="flex items-center gap-gutter-sm min-w-0">
          <span class="material-symbols-outlined text-ds-primary text-title-sm shrink-0" aria-hidden="true">call</span>
          <span class="font-mono text-mono-sm text-ds-on-surface truncate tabular-nums">{{ guestPhone }}</span>
        </div>
        <button
          type="button"
          @click="changePhone"
          class="font-label text-label-md text-ds-primary hover:underline shrink-0"
        >
          Ganti
        </button>
      </div>

      <!-- Guest Phone Input Card -->
      <section v-if="!authStore.isAuthenticated && showPhoneInput" aria-label="Cari Pesanan">
        <DsCard variant="elevated" radius="lg" padding="lg" class="flex flex-col items-center text-center gap-gutter-md">
          <div class="w-14 h-14 rounded-full bg-ds-surface-container border border-ds-outline-variant flex items-center justify-center text-ds-primary">
            <span class="material-symbols-outlined text-[28px]" aria-hidden="true">call</span>
          </div>
          <div class="space-y-1">
            <h2 class="font-headline text-headline-lg-mobile text-ds-on-surface">Lihat Status Pesanan</h2>
            <p class="font-body text-body-sm text-ds-on-surface-variant">
              Masukkan nomor HP yang digunakan saat memesan
            </p>
          </div>

          <div class="w-full flex flex-col gap-gutter-sm pt-1">
            <input
              v-model="phoneInputValue"
              type="tel"
              placeholder="Contoh: 08123456789"
              class="ds-input w-full rounded-ds-md bg-ds-surface border border-ds-outline px-gutter-md py-gutter-md font-body text-body-md text-ds-on-surface placeholder:text-ds-on-surface-variant/70 focus:outline-none focus:border-ds-primary focus:ring-1 focus:ring-ds-primary"
              @keyup.enter="handlePhoneSubmit"
            />
            <DsButton
              variant="primary"
              size="md"
              class="w-full py-gutter-md"
              :disabled="!phoneInputValue"
              @click="handlePhoneSubmit"
            >
              <span>Lihat Pesanan</span>
            </DsButton>
          </div>
        </DsCard>
      </section>

      <!-- Loaded Orders View -->
      <template v-else>

        <!-- Loading Skeleton -->
        <div v-if="loading" class="flex flex-col gap-gutter-md">
          <div class="h-48 rounded-ds-lg bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
          <div class="h-36 rounded-ds-lg bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
          <div class="h-24 rounded-ds-lg bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
        </div>

        <template v-else>

          <!-- Filter Chips -->
          <section aria-label="Filter Status" class="-mx-page-margin">
            <div class="flex items-center gap-gutter-sm overflow-x-auto no-scrollbar px-page-margin py-gutter-xs">
              <DsChip
                v-for="tab in tabs"
                :key="tab.id"
                :active="activeTab === tab.id"
                @click="activeTab = tab.id"
              >
                <span>{{ tab.label }}</span>
              </DsChip>
            </div>
          </section>

          <!-- Active Order Live Status Card -->
          <template v-if="showActiveHighlight && activeOrder">
            <section aria-label="Pesanan Aktif">
              <div
                role="button"
                tabindex="0"
                @click="router.push(`/customer/order/${activeOrder.id}`)"
                @keydown.enter="router.push(`/customer/order/${activeOrder.id}`)"
                class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant p-gutter-lg flex flex-col gap-gutter-lg cursor-pointer transition-colors duration-state-change ease-state-change hover:border-ds-outline"
              >
                <div class="flex items-center justify-between gap-gutter-sm flex-wrap">
                  <div class="flex items-center gap-gutter-sm min-w-0">
                    <span class="font-mono text-mono-sm text-ds-on-surface bg-ds-surface-low px-gutter-sm py-gutter-xs rounded-ds-sm border border-ds-outline-variant tabular-nums">
                      #{{ activeOrder.invoice_number }}
                    </span>
                    <span class="font-label text-label-md text-ds-on-surface-variant truncate">
                      {{ getOrderModeText(activeOrder) }}
                    </span>
                  </div>
                  <span class="px-gutter-md py-gutter-xs rounded-full bg-ds-surface-container text-ds-primary font-label text-label-md shrink-0">
                    {{ getPaymentBadgeLabel(activeOrder) }}
                  </span>
                </div>

                <div class="flex flex-col gap-gutter-xs">
                  <h2 class="font-headline text-headline-lg-mobile text-ds-on-surface leading-tight">
                    Pesanan Sedang Dikukus
                  </h2>
                  <p class="font-body text-body-md text-ds-on-surface-variant">
                    <template v-if="activeOrder.table?.name">
                      Pesananmu sedang disiapkan dan langsung diantar ke {{ activeOrder.table.name }}.
                    </template>
                    <template v-else>
                      Pesananmu sedang disiapkan. Silakan ambil di kasir saat sudah siap.
                    </template>
                  </p>
                </div>

                <!-- 3-Step Order Progress Tracker -->
                <div class="grid grid-cols-3 gap-gutter-sm pt-gutter-xs">
                  <!-- Step 1: Done -->
                  <div class="flex flex-col items-center gap-gutter-xs text-center">
                    <div class="w-9 h-9 rounded-full bg-ds-primary text-ds-on-primary flex items-center justify-center">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">check</span>
                    </div>
                    <span class="font-label text-label-md text-ds-on-surface">Diterima</span>
                  </div>

                  <!-- Step 2: Active -->
                  <div class="flex flex-col items-center gap-gutter-xs text-center">
                    <div class="w-9 h-9 rounded-full bg-ds-surface-container text-ds-primary border-2 border-ds-primary flex items-center justify-center">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">soup_kitchen</span>
                    </div>
                    <span class="font-label text-label-md text-ds-primary">Dikukus</span>
                  </div>

                  <!-- Step 3: Pending -->
                  <div class="flex flex-col items-center gap-gutter-xs text-center">
                    <div class="w-9 h-9 rounded-full bg-ds-surface-low text-ds-on-surface-variant border border-ds-outline-variant flex items-center justify-center">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">room_service</span>
                    </div>
                    <span class="font-label text-label-md text-ds-on-surface-variant">Disajikan</span>
                  </div>
                </div>
              </div>
            </section>

            <!-- Active Order Items Breakdown -->
            <section aria-label="Rincian Pesanan" class="flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between gap-gutter-sm">
                <h3 class="font-title text-title-md text-ds-on-surface">Rincian Pesanan</h3>
                <div class="flex items-center gap-gutter-sm">
                  <span class="font-label text-label-md text-ds-on-surface-variant tabular-nums">
                    {{ activeOrder.items?.length || 0 }} item
                  </span>
                  <router-link
                    :to="`/customer/order/${activeOrder.id}`"
                    class="font-label text-label-md text-ds-primary hover:underline"
                  >
                    Detail →
                  </router-link>
                </div>
              </div>

              <div class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant divide-y divide-ds-outline-variant overflow-hidden">
                <div
                  v-for="(item, idx) in activeOrder.items || []"
                  :key="item.id || idx"
                  class="p-gutter-md flex items-start justify-between gap-gutter-md"
                >
                  <div class="min-w-0">
                    <p class="font-title text-title-sm text-ds-on-surface">
                      {{ item.quantity }}x {{ getItemName(item) }}
                    </p>
                    <p v-if="item.note" class="font-body text-body-sm text-ds-on-surface-variant italic">
                      {{ item.note }}
                    </p>
                    <p v-else class="font-body text-body-sm text-ds-on-surface-variant tabular-nums">
                      {{ formatCurrency(item.unit_price || (item.subtotal / (item.quantity || 1))) }} / item
                    </p>
                  </div>
                  <span class="font-label text-label-md text-ds-on-surface tabular-nums shrink-0">
                    {{ formatCurrency(item.subtotal) }}
                  </span>
                </div>

                <div class="p-gutter-md bg-ds-surface-low flex items-center justify-between gap-gutter-sm">
                  <span class="font-title text-title-sm text-ds-on-surface">Total Pembayaran</span>
                  <span class="font-title text-title-md text-ds-primary tabular-nums">
                    {{ formatCurrency(activeOrder.total) }}
                  </span>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-gutter-md">
                <button
                  type="button"
                  @click="openHelpModal"
                  class="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-ds-surface-lowest text-ds-on-surface border border-ds-outline-variant font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-ds-surface-low active:scale-95"
                >
                  <span class="material-symbols-outlined text-title-sm" aria-hidden="true">support_agent</span>
                  <span>Panggil Pelayan</span>
                </button>

                <router-link
                  to="/customer/menu"
                  class="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-ds-primary text-ds-on-primary font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-ds-primary-container active:scale-95"
                >
                  <span class="material-symbols-outlined text-title-sm" aria-hidden="true">add</span>
                  <span>Tambah Pesanan</span>
                </router-link>
              </div>
            </section>
          </template>

          <!-- Past Order History -->
          <section v-if="historyOrders.length > 0" aria-label="Riwayat Pesanan" class="flex flex-col gap-gutter-md">
            <h3 class="font-title text-title-md text-ds-on-surface">
              {{ showActiveHighlight ? 'Riwayat Sebelumnya' : 'Daftar Pesanan' }}
            </h3>

            <div class="flex flex-col gap-gutter-sm">
              <article
                v-for="order in historyOrders"
                :key="order.id"
                role="button"
                tabindex="0"
                @click="router.push(`/customer/order/${order.id}`)"
                @keydown.enter="router.push(`/customer/order/${order.id}`)"
                class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer transition-colors duration-state-change ease-state-change hover:border-ds-outline active:scale-[0.99]"
              >
                <div class="flex flex-col gap-gutter-xs min-w-0">
                  <div class="flex items-center gap-gutter-xs flex-wrap">
                    <span class="font-mono text-mono-sm text-ds-on-surface-variant tabular-nums">
                      #{{ order.invoice_number }}
                    </span>
                    <span class="font-body text-body-sm text-ds-on-surface-variant">
                      · {{ formatDate(order.created_at) }}
                    </span>
                  </div>
                  <p class="font-title text-title-sm text-ds-on-surface truncate">
                    {{ getOrderSummary(order) }}
                  </p>
                  <p
                    class="font-label text-label-md tabular-nums"
                    :class="order.status === 'cancelled' ? 'text-ds-error' : 'text-ds-primary'"
                  >
                    {{ formatCurrency(order.total) }} · {{ getStatusLabel(order.status) }}
                  </p>
                </div>

                <router-link
                  v-if="order.status === 'completed'"
                  to="/customer/menu"
                  @click.stop
                  class="shrink-0 px-gutter-md py-gutter-sm rounded-full bg-ds-surface-container text-ds-primary border border-ds-outline-variant font-label text-label-md hover:bg-ds-surface-high"
                >
                  Pesan Lagi
                </router-link>
                <span
                  v-else
                  class="shrink-0 px-gutter-md py-gutter-sm rounded-full bg-ds-surface-low text-ds-on-surface border border-ds-outline-variant font-label text-label-md"
                >
                  Detail
                </span>
              </article>
            </div>
          </section>

          <!-- Empty State (no active highlight and no history matching tab) -->
          <section
            v-if="!showActiveHighlight && historyOrders.length === 0"
            class="py-8"
          >
            <DsCard variant="low" radius="lg" padding="lg" class="flex flex-col items-center text-center gap-gutter-md">
              <div class="w-16 h-16 rounded-full bg-ds-surface-container border border-ds-outline-variant flex items-center justify-center text-ds-primary">
                <span class="material-symbols-outlined text-[32px]" aria-hidden="true">receipt_long</span>
              </div>
              <div class="space-y-1">
                <h2 class="font-title text-title-md text-ds-on-surface">Belum ada pesanan</h2>
                <p class="font-body text-body-sm text-ds-on-surface-variant">
                  Pesananmu akan muncul di sini setelah checkout.
                </p>
              </div>
              <DsButton variant="primary" size="md" to="/customer/menu">
                <span class="material-symbols-outlined text-title-sm" aria-hidden="true">restaurant_menu</span>
                <span>Jelajahi Menu</span>
              </DsButton>
            </DsCard>
          </section>

        </template>
      </template>

    </main>
  </div>
</template>
