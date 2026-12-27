<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '@/api'
import Swal from 'sweetalert2'
import LazyImage from '@/components/LazyImage.vue'
import { useSettingsStore } from '@/stores/settings'
import DsButton from '@/components/customer/DsButton.vue'
import DsCard from '@/components/customer/DsCard.vue'

const route = useRoute()
const router = useRouter()
const settingsStore = useSettingsStore()

const order = ref(null)
const loading = ref(true)
const pollInterval = ref(null)

onMounted(() => {
  settingsStore.loadSettings()
  fetchOrderDetail()
  startPolling()
})

onUnmounted(() => {
  stopPolling()
})

function startPolling() {
  pollInterval.value = setInterval(() => {
    if (order.value && order.value.status === 'pending') {
      fetchOrderDetail(true)
    } else if (order.value && order.value.status !== 'pending') {
      stopPolling()
    }
  }, 5000)
}

function stopPolling() {
  if (pollInterval.value) {
    clearInterval(pollInterval.value)
    pollInterval.value = null
  }
}

const isTransferPending = computed(() => {
  return order.value?.status === 'pending' && order.value?.payment_method?.type === 'transfer'
})

const confirmTransferWhatsappUrl = computed(() => {
  const raw = (settingsStore.settings.store_phone || '').replace(/\D/g, '')
  if (!raw || !order.value) return null
  const normalized = raw.startsWith('0') ? `62${raw.slice(1)}` : raw
  const customerName = order.value.customer?.name || order.value.customer_name || 'Pelanggan'
  const bankName = order.value.payment_method?.name || 'Transfer Bank'
  const msg = [
    `Halo ${settingsStore.storeName}, saya ingin konfirmasi pembayaran transfer:`,
    `• No. Invoice: #${order.value.invoice_number}`,
    `• Nama: ${customerName}`,
    `• Total: ${formatCurrency(order.value.total)}`,
    `• Tujuan: ${bankName}`,
    `Berikut saya lampirkan bukti transfernya.`
  ].join('\n')
  return `https://wa.me/${normalized}?text=${encodeURIComponent(msg)}`
})

async function fetchOrderDetail(silent = false) {
  if (!silent) loading.value = true
  try {
    const response = await api.get(`/transactions/${route.params.id}`)
    order.value = response.data
  } catch (error) {
    console.error('Failed to fetch order detail:', error)
  } finally {
    if (!silent) loading.value = false
  }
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

const statusHeadline = computed(() => {
  switch (order.value?.status) {
    case 'pending': return 'Pesanan Sedang Dikukus'
    case 'completed': return 'Pesanan Telah Disajikan'
    case 'cancelled': return 'Pesanan Dibatalkan'
    default: return 'Status Pesanan'
  }
})

const statusDescription = computed(() => {
  if (!order.value) return ''
  if (order.value.status === 'pending') {
    if (order.value.table?.name) {
      return `Pesananmu sedang disiapkan dan langsung diantar ke ${order.value.table.name}.`
    }
    return 'Pesananmu sedang disiapkan. Silakan ambil di kasir saat sudah siap.'
  }
  if (order.value.status === 'completed') {
    return 'Terima kasih sudah memesan di Dimsum Sarang. Selamat menikmati!'
  }
  if (order.value.status === 'cancelled') {
    return 'Pesanan ini telah dibatalkan. Silakan hubungi kasir jika ada pertanyaan.'
  }
  return ''
})

const paymentBadgeLabel = computed(() => {
  if (!order.value) return ''
  const methodName = order.value.payment_method?.name || 'Kasir'
  if (order.value.status === 'cancelled') return 'Dibatalkan'
  if (order.value.payment_status === 'paid' || order.value.paid_amount >= order.value.total) {
    return `Lunas · ${methodName}`
  }
  return `Menunggu · ${methodName}`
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
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

function getItemImage(item) {
  return item.package_combination?.image || item.product?.image || item.package?.image || null
}

function getItemName(item) {
  return item.product?.name || item.package_combination?.name || item.package?.name || item.name || 'Item'
}

function goBack() {
  router.back()
}
</script>

<template>
  <div class="min-h-screen max-w-md mx-auto bg-ds-surface text-ds-on-surface font-body flex flex-col ds-motion transition-colors">

    <!-- Contextual Sticky Header -->
    <header class="sticky top-0 z-20 bg-ds-surface border-b border-ds-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
      <div class="flex items-center gap-gutter-md min-w-0">
        <DsButton variant="icon" size="sm" aria-label="Kembali" @click="goBack">
          <span class="material-symbols-outlined text-title-md text-ds-on-surface" aria-hidden="true">arrow_back</span>
        </DsButton>
        <h1 class="font-title text-title-md text-ds-on-surface truncate">Detail Pesanan</h1>
      </div>

      <DsButton variant="icon" size="sm" aria-label="Bantuan pesanan" @click="openHelpModal">
        <span class="material-symbols-outlined text-title-md" aria-hidden="true">help_outline</span>
      </DsButton>
    </header>

    <!-- Loading Skeleton -->
    <main v-if="loading" class="flex-1 px-page-margin pt-gutter-lg pb-6 flex flex-col gap-gutter-md">
      <div class="h-52 rounded-ds-lg bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
      <div class="h-64 rounded-ds-lg bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
    </main>

    <!-- Order Content -->
    <main v-else-if="order" class="flex-1 px-page-margin pt-gutter-lg pb-6 flex flex-col gap-section">

      <!-- 1. Live Status & Progress Card -->
      <section aria-label="Status Pesanan">
        <DsCard variant="elevated" radius="lg" padding="lg" class="flex flex-col gap-gutter-lg">
          <div class="flex items-center justify-between gap-gutter-sm flex-wrap">
            <div class="flex items-center gap-gutter-sm min-w-0">
              <span class="font-mono text-mono-sm text-ds-on-surface bg-ds-surface-low px-gutter-sm py-gutter-xs rounded-ds-sm border border-ds-outline-variant tabular-nums">
                #{{ order.invoice_number }}
              </span>
              <span class="font-label text-label-md text-ds-on-surface-variant truncate">
                {{ order.table?.name ? `Dine-in · ${order.table.name}` : 'Takeaway' }}
              </span>
            </div>

            <span
              class="px-gutter-md py-gutter-xs rounded-full font-label text-label-md shrink-0"
              :class="order.status === 'cancelled'
                ? 'bg-ds-error-container text-ds-on-error-container'
                : 'bg-ds-surface-container text-ds-primary'"
            >
              {{ paymentBadgeLabel }}
            </span>
          </div>

          <div class="flex flex-col gap-gutter-xs">
            <h2 class="font-headline text-headline-lg-mobile text-ds-on-surface leading-tight">
              {{ statusHeadline }}
            </h2>
            <p class="font-body text-body-md text-ds-on-surface-variant">
              {{ statusDescription }}
            </p>
          </div>

          <!-- 3-Step Order Progress Tracker -->
          <div v-if="order.status !== 'cancelled'" class="grid grid-cols-3 gap-gutter-sm pt-gutter-xs">
            <!-- Step 1: Diterima -->
            <div class="flex flex-col items-center gap-gutter-xs text-center">
              <div class="w-9 h-9 rounded-full bg-ds-primary text-ds-on-primary flex items-center justify-center">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">check</span>
              </div>
              <span class="font-label text-label-md text-ds-on-surface">Diterima</span>
            </div>

            <!-- Step 2: Dikukus -->
            <div class="flex flex-col items-center gap-gutter-xs text-center">
              <div
                class="w-9 h-9 rounded-full flex items-center justify-center"
                :class="order.status === 'completed'
                  ? 'bg-ds-primary text-ds-on-primary'
                  : 'bg-ds-surface-container text-ds-primary border-2 border-ds-primary'"
              >
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">
                  {{ order.status === 'completed' ? 'check' : 'soup_kitchen' }}
                </span>
              </div>
              <span
                class="font-label text-label-md"
                :class="order.status === 'completed' ? 'text-ds-on-surface' : 'text-ds-primary'"
              >
                Dikukus
              </span>
            </div>

            <!-- Step 3: Disajikan -->
            <div class="flex flex-col items-center gap-gutter-xs text-center">
              <div
                class="w-9 h-9 rounded-full flex items-center justify-center"
                :class="order.status === 'completed'
                  ? 'bg-ds-primary text-ds-on-primary'
                  : 'bg-ds-surface-low text-ds-on-surface-variant border border-ds-outline-variant'"
              >
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">
                  {{ order.status === 'completed' ? 'check' : 'room_service' }}
                </span>
              </div>
              <span
                class="font-label text-label-md"
                :class="order.status === 'completed' ? 'text-ds-primary' : 'text-ds-on-surface-variant'"
              >
                Disajikan
              </span>
            </div>
          </div>

          <!-- Cancelled Banner -->
          <div
            v-else
            class="rounded-ds-md bg-ds-error-container text-ds-on-error-container p-gutter-md flex items-center gap-gutter-sm"
          >
            <span class="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">cancel</span>
            <p class="font-body text-body-sm">Pesanan dibatalkan dan tidak dilanjutkan ke dapur.</p>
          </div>

          <!-- Meta Details -->
          <div class="grid grid-cols-2 gap-gutter-md pt-gutter-md border-t border-ds-outline-variant">
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="font-label text-label-sm text-ds-on-surface-variant uppercase tracking-wide">Pemesan</span>
              <span class="font-title text-title-sm text-ds-on-surface truncate capitalize">
                {{ order.customer?.name || order.customer_name || 'Guest' }}
              </span>
            </div>
            <div class="flex flex-col gap-0.5 text-right min-w-0">
              <span class="font-label text-label-sm text-ds-on-surface-variant uppercase tracking-wide">Waktu Pesan</span>
              <span class="font-body text-body-sm text-ds-on-surface tabular-nums">
                {{ formatDate(order.created_at) }}
              </span>
            </div>
          </div>
        </DsCard>
      </section>

      <!-- 2. Active Order Items Breakdown -->
      <section aria-label="Rincian Pesanan" class="flex flex-col gap-gutter-md">
        <div class="flex items-center justify-between gap-gutter-sm">
          <h3 class="font-title text-title-md text-ds-on-surface">Rincian Pesanan</h3>
          <span class="font-label text-label-md text-ds-on-surface-variant tabular-nums">
            {{ order.items?.length || 0 }} item
          </span>
        </div>

        <div class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant divide-y divide-ds-outline-variant overflow-hidden">
          <div
            v-for="item in order.items || []"
            :key="item.id"
            class="p-gutter-md flex items-start gap-gutter-md"
          >
            <div class="w-12 h-12 rounded-ds bg-ds-surface-low border border-ds-outline-variant shrink-0 overflow-hidden">
              <LazyImage
                v-if="getItemImage(item)"
                :src="getItemImage(item)"
                :alt="getItemName(item)"
                class="w-full h-full object-cover block"
              />
              <div v-else class="w-full h-full flex items-center justify-center text-ds-primary/60">
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">ramen_dining</span>
              </div>
            </div>

            <div class="flex-1 min-w-0">
              <p class="font-title text-title-sm text-ds-on-surface leading-snug">
                {{ item.quantity }}x {{ getItemName(item) }}
              </p>
              <p v-if="item.note" class="font-body text-body-sm text-ds-secondary italic">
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

          <!-- Summary Footer -->
          <div class="p-gutter-md bg-ds-surface-low flex flex-col gap-gutter-xs">
            <div class="flex items-center justify-between gap-gutter-sm">
              <span class="font-body text-body-sm text-ds-on-surface-variant">Subtotal</span>
              <span class="font-body text-body-sm text-ds-on-surface tabular-nums">
                {{ formatCurrency(order.subtotal ?? order.total) }}
              </span>
            </div>
            <div v-if="order.discount > 0" class="flex items-center justify-between gap-gutter-sm">
              <span class="font-body text-body-sm text-ds-on-surface-variant">Diskon</span>
              <span class="font-body text-body-sm text-ds-primary tabular-nums">
                -{{ formatCurrency(order.discount) }}
              </span>
            </div>
            <div class="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-ds-outline-variant">
              <span class="font-title text-title-sm text-ds-on-surface">Total Pembayaran</span>
              <span class="font-title text-title-md text-ds-primary tabular-nums">
                {{ formatCurrency(order.total) }}
              </span>
            </div>
            <template v-if="order.paid_amount > 0">
              <div class="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
                <span class="font-body text-body-sm text-ds-on-surface-variant">Jumlah Dibayar</span>
                <span class="font-label text-label-md text-ds-on-surface tabular-nums">
                  {{ formatCurrency(order.paid_amount) }}
                </span>
              </div>
              <div v-if="order.change_amount > 0" class="flex items-center justify-between gap-gutter-sm">
                <span class="font-body text-body-sm text-ds-on-surface-variant">Kembalian</span>
                <span class="font-label text-label-md text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {{ formatCurrency(order.change_amount) }}
                </span>
              </div>
            </template>
          </div>
        </div>

        <!-- Kirim Bukti Transfer WA (untuk Transfer Pending) -->
        <a
          v-if="isTransferPending && confirmTransferWhatsappUrl"
          :href="confirmTransferWhatsappUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-emerald-600 text-white font-label text-label-lg shadow-sm hover:bg-emerald-700 active:scale-[0.98] transition-all"
        >
          <span class="material-symbols-outlined text-title-sm" aria-hidden="true">chat</span>
          <span>Kirim Bukti Transfer via WA</span>
        </a>

        <!-- Action Row -->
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

    </main>

    <!-- Not Found State -->
    <main v-else class="flex-1 px-page-margin flex items-center justify-center py-12">
      <DsCard variant="low" radius="lg" padding="lg" class="w-full text-center flex flex-col items-center gap-gutter-md">
        <div class="w-14 h-14 rounded-full bg-ds-surface-container border border-ds-outline-variant flex items-center justify-center text-ds-primary">
          <span class="material-symbols-outlined text-[28px]" aria-hidden="true">receipt_long</span>
        </div>
        <div class="space-y-1">
          <h2 class="font-title text-title-md text-ds-on-surface">Pesanan tidak ditemukan</h2>
          <p class="font-body text-body-sm text-ds-on-surface-variant">
            Pastikan nomor pesanan benar atau kembali ke halaman sebelumnya.
          </p>
        </div>
        <DsButton variant="secondary" size="md" @click="goBack">
          <span>Kembali</span>
        </DsButton>
      </DsCard>
    </main>

  </div>
</template>
