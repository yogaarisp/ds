<script setup>
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useCartStore } from '@/stores/cart'
import { useAuthStore } from '@/stores/auth'
import { usePrinter } from '@/composables/usePrinter'
import api, { tableApi, STORAGE_BASE_URL } from '@/api'
import Swal from 'sweetalert2'
import LazyImage from '@/components/LazyImage.vue'
import DsButton from '@/components/customer/DsButton.vue'
import DsCard from '@/components/customer/DsCard.vue'

const router = useRouter()
const cartStore = useCartStore()
const authStore = useAuthStore()
const { autoPrint, printerConnected, thermalPrinter } = usePrinter()

const paymentMethods = ref([])
const selectedPaymentMethod = ref(null)
const loading = ref(false)
const processing = ref(false)
const isMounted = ref(false)
const guestName = ref('')
const guestPhone = ref(localStorage.getItem('guest_phone') || '')
const editingNoteId = ref(null)

// Table selection
const showTableModal = ref(false)
const tables = ref([])
const selectedTable = ref(null)
const loadingTables = ref(false)

// Transfer details modal
const showTransferModal = ref(false)
const selectedTransferMethod = ref(null)
const allPaymentMethods = ref([]) // Store all original payment methods

const transferMethods = computed(() => {
  return allPaymentMethods.value.filter(pm => pm.type === 'transfer' && pm.is_active)
})

const selectedQrisMethod = computed(() => {
  if (!selectedPaymentMethod.value) return null
  const found = paymentMethods.value.find(p => p.id === selectedPaymentMethod.value)
  if (found && found.type === 'qris' && found.qr_code_image) return found
  return null
})

// Body scroll lock for table & transfer modals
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
  [showTableModal, showTransferModal],
  ([tableOpen, transferOpen]) => {
    if (tableOpen || transferOpen) {
      lockBodyScroll()
    } else {
      unlockBodyScroll()
    }
  }
)

onMounted(async () => {
  isMounted.value = true

  // Wait a tick to ensure cartStore has fully initialized from localStorage
  await new Promise(resolve => setTimeout(resolve, 50))

  console.log('🛒 Cart mounted - Auth & Table check:', {
    isAuthenticated: authStore.isAuthenticated,
    hasTable: cartStore.hasTable,
    tableCode: cartStore.tableCode,
    tableName: cartStore.tableName,
    localStorage_table_code: localStorage.getItem('customer_table_code'),
    localStorage_table_name: localStorage.getItem('customer_table_name')
  })

  // Prompt auth if guest without table
  if (!authStore.isAuthenticated && !cartStore.hasTable) {
    console.log('⚠️ Guest without table - showing auth prompt')
    authStore.promptAuthChoice()
    return // Don't load payment methods if showing auth prompt
  }

  console.log('✅ Cart access allowed - loading data')
  await fetchPaymentMethods()
  await fetchTables()
})

onUnmounted(() => {
  isMounted.value = false
  unlockBodyScroll()
})

async function fetchPaymentMethods() {
  if (!isMounted.value) return
  loading.value = true
  try {
    const response = await api.get('/payment-methods')
    if (isMounted.value) {
      // Store all original methods
      allPaymentMethods.value = response.data.filter(pm => pm.is_active)

      // Group payment methods - show only one "Transfer" option if there are transfer methods
      const transfers = allPaymentMethods.value.filter(pm => pm.type === 'transfer')
      const nonTransfers = allPaymentMethods.value.filter(pm => pm.type !== 'transfer')

      // If there are transfer methods, add a grouped "Transfer" option
      if (transfers.length > 0) {
        paymentMethods.value = [
          ...nonTransfers,
          {
            id: 'transfer-group',
            name: 'Transfer Bank',
            type: 'transfer',
            is_active: true,
            is_group: true // Flag to identify this as a group
          }
        ]
      } else {
        paymentMethods.value = nonTransfers
      }

      // Set default to first method
      if (paymentMethods.value.length > 0) {
        selectedPaymentMethod.value = paymentMethods.value[0].id
      }
    }
  } catch (error) {
    console.error('Failed to fetch payment methods:', error)
  } finally {
    if (isMounted.value) {
      loading.value = false
    }
  }
}

async function fetchTables() {
  if (!isMounted.value) return
  loadingTables.value = true
  try {
    const response = await tableApi.getAll()
    if (isMounted.value) {
      tables.value = response.data.filter(table => table.status !== 'occupied')

      // Set selected table if already has table from QR scan
      if (cartStore.hasTable) {
        selectedTable.value = tables.value.find(t => t.code === cartStore.tableCode)
      }
    }
  } catch (error) {
    console.error('Failed to fetch tables:', error)
  } finally {
    if (isMounted.value) {
      loadingTables.value = false
    }
  }
}

function formatCurrency(value) {
  const num = Math.round(Number(value) || 0)
  return 'Rp' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function getPaymentMaterialIcon(method) {
  const name = (method?.name || '').toLowerCase()
  const type = (method?.type || '').toLowerCase()

  if (type === 'cash') return 'point_of_sale'
  if (name.includes('qris') || type === 'qris') return 'qr_code_2'
  if (type === 'ewallet') return 'account_balance_wallet'
  return 'account_balance'
}

function getPaymentSubtitle(method) {
  const type = (method?.type || '').toLowerCase()
  if (method.is_group) {
    if (selectedTransferMethod.value) {
      return `${selectedTransferMethod.value.name} · ${selectedTransferMethod.value.account_number}`
    }
    return 'Pilih rekening tujuan transfer'
  }
  if (type === 'cash') return 'Tunai atau debit saat pesanan siap'
  if (type === 'qris') return 'Bayar instan dari HP, tanpa antre'
  if (type === 'ewallet') return 'Pembayaran dompet digital'
  return 'Transfer manual / otomatis'
}

function isMethodSelected(method) {
  if (method.is_group) {
    return (
      selectedPaymentMethod.value === 'transfer-group' ||
      transferMethods.value.some(bank => bank.id === selectedPaymentMethod.value)
    )
  }
  return selectedPaymentMethod.value === method.id
}

function toggleNoteEditor(cartId) {
  editingNoteId.value = editingNoteId.value === cartId ? null : cartId
}

function handlePaymentSelection(method) {
  // If it's the transfer group, show bank list modal
  if (method.id === 'transfer-group' || method.is_group) {
    showTransferModal.value = true
    return
  }

  selectedPaymentMethod.value = method.id

  // Show transfer details modal for ewallet payments
  if (method.type === 'ewallet' && method.account_number) {
    selectedTransferMethod.value = method
    showTransferModal.value = true
  }
}

function selectTransferBank(method) {
  selectedTransferMethod.value = method
  selectedPaymentMethod.value = method.id
  showTransferModal.value = false
}

async function copyToClipboard(text, label) {
  try {
    await navigator.clipboard.writeText(text)
    Swal.fire({
      icon: 'success',
      title: 'Tersalin!',
      text: `${label} berhasil disalin`,
      timer: 1500,
      showConfirmButton: false,
      width: '280px',
      customClass: {
        popup: 'rounded-2xl font-body text-body-md',
        title: 'font-title text-title-md',
        htmlContainer: 'font-body text-body-sm'
      }
    })
  } catch (err) {
    console.error('Failed to copy:', err)
    Swal.fire({
      icon: 'error',
      title: 'Gagal',
      text: 'Gagal menyalin ke clipboard',
      timer: 1500,
      showConfirmButton: false,
      width: '280px',
      customClass: {
        popup: 'rounded-2xl font-body text-body-md',
        title: 'font-title text-title-md',
        htmlContainer: 'font-body text-body-sm'
      }
    })
  }
}

async function handleCheckout() {
  if (!selectedPaymentMethod.value) {
    Swal.fire({
      icon: 'error',
      title: 'Error',
      text: 'Pilih metode pembayaran',
      confirmButtonColor: '#A73400',
      width: '300px',
      customClass: { popup: 'rounded-2xl', title: 'font-title text-title-md' }
    })
    return
  }

  // If transfer group selected but no bank chosen, show error
  if (selectedPaymentMethod.value === 'transfer-group' && !selectedTransferMethod.value) {
    Swal.fire({
      icon: 'warning',
      title: 'Pilih Bank',
      text: 'Silakan pilih bank untuk transfer',
      confirmButtonColor: '#A73400',
      width: '300px',
      customClass: {
        popup: 'rounded-2xl',
        title: 'font-title text-title-md',
        htmlContainer: 'font-body text-body-md'
      }
    })
    showTransferModal.value = true
    return
  }

  // Validate phone for guest
  if (!authStore.isAuthenticated && !guestPhone.value) {
    Swal.fire({
      icon: 'warning',
      title: 'No. HP Diperlukan',
      text: 'Masukkan nomor HP untuk melacak pesanan Anda',
      confirmButtonColor: '#A73400',
      width: '300px',
      customClass: {
        popup: 'rounded-2xl',
        title: 'font-title text-title-md',
        htmlContainer: 'font-body text-body-md'
      }
    })
    return
  }

  if (isMounted.value) {
    processing.value = true
  }
  try {
    const items = cartStore.cart.map(item => ({
      type: item.type,
      product_id: item.type === 'product' ? item.id : undefined,
      package_combination_id: item.type === 'package' ? item.package_combination_id : undefined,
      inventory_id: item.type === 'inventory' ? item.inventory_id : undefined,
      quantity: item.quantity,
      is_frozen: item.is_frozen || false,
      unit_price: item.price,
      subtotal: item.price * item.quantity,
      note: item.note || ''
    }))

    // Use selected transfer bank ID if transfer group was selected
    const paymentMethodId = selectedPaymentMethod.value === 'transfer-group'
      ? selectedTransferMethod.value.id
      : selectedPaymentMethod.value

    const payload = {
      customer_id: authStore.user?.id,
      payment_method_id: paymentMethodId,
      order_type: 'instant',
      items: items,
      total_amount: cartStore.subtotal,
      paid_amount: 0,
      payment_status: 'pending',
      table_code: cartStore.tableCode || null,
      customer_name: guestName.value || null,
      customer_phone: guestPhone.value || null
    }

    const response = await api.post('/transactions', payload)

    // Save guest phone to localStorage for future use
    if (guestPhone.value) {
      localStorage.setItem('guest_phone', guestPhone.value)
    }

    // Auto print receipt if enabled and printer connected
    if (autoPrint.value && printerConnected.value) {
      try {
        await printReceipt(response.data)
      } catch (printError) {
        console.error('Print failed:', printError)
        // Don't block the flow if print fails
      }
    }

    // Clear Cart & Table
    cartStore.clearCart()
    cartStore.clearTable()

    router.push(`/customer/order/${response.data.id}`)

  } catch (error) {
    console.error('Checkout failed:', error)
    Swal.fire({
      icon: 'error',
      title: 'Gagal Checkout',
      text: error.response?.data?.message || 'Terjadi kesalahan saat memproses pesanan',
      confirmButtonColor: '#A73400',
      customClass: {
        popup: 'rounded-2xl',
        title: 'font-bold'
      }
    })
  } finally {
    if (isMounted.value) {
      processing.value = false
    }
  }
}

const deliveryType = ref(cartStore.hasTable ? 'dine_in' : 'takeaway')

function handleDeliveryTypeSelection(type) {
  if (type === 'delivery') {
    Swal.fire({
      icon: 'info',
      title: 'Segera Hadir!',
      text: 'Layanan delivery akan segera tersedia.',
      confirmButtonColor: '#A73400',
      confirmButtonText: 'Oke',
      width: '260px',
      padding: '1em',
      customClass: {
        popup: 'rounded-2xl',
        title: 'font-title text-title-md mb-1',
        htmlContainer: 'font-body text-body-sm text-ds-on-surface-variant m-0',
        confirmButton: 'px-4 py-1.5 font-label text-label-md rounded-full'
      }
    })
    return
  }

  if (type === 'dine_in') {
    // Show table selection modal if not already have table
    if (!cartStore.hasTable) {
      showTableModal.value = true
      return
    }
  }

  deliveryType.value = type
}

function selectTable(table) {
  selectedTable.value = table
  cartStore.setTable(table.code, table.name)

  // Set expiry 45 minutes from now
  const expiryTime = Date.now() + (45 * 60 * 1000)
  cartStore.setTableExpiry(expiryTime)

  deliveryType.value = 'dine_in'
  showTableModal.value = false
}

function closeTableModal() {
  showTableModal.value = false
  // Reset to takeaway if no table selected
  if (!cartStore.hasTable) {
    deliveryType.value = 'takeaway'
  }
}

async function printReceipt(transactionData) {
  try {
    // Prepare receipt data (store info will be auto-loaded from settings)
    const receiptData = {
      transactionNumber: transactionData.transaction_number || transactionData.id,
      date: new Date(transactionData.created_at || Date.now()).toLocaleString('id-ID'),
      cashier: authStore.user?.name || 'Guest',
      tableName: cartStore.tableName || transactionData.table_name,
      customerName: transactionData.customer_name || guestName.value,
      items: transactionData.items.map(item => {
        // Check ALL possible places for frozen status
        const isFrozen =
          item.is_frozen ||
          item.frozen ||
          (item.notes && item.notes.includes('Frozen')) ||
          (item.product_name && item.product_name.includes('Frozen')) ||
          (item.package_name && item.package_name.includes('Frozen')) ||
          (item.name && item.name.includes('Frozen'));

        const itemName = item.product_name || item.package_name || item.name;

        console.log('🧾 Customer cart item:', {
          item,
          itemName,
          isFrozen
        });

        return {
          name: itemName,
          quantity: item.quantity,
          price: item.unit_price,
          subtotal: item.subtotal,
          frozen: isFrozen,
          is_frozen: isFrozen
        }
      }),
      subtotal: transactionData.total_amount,
      discount: transactionData.discount_amount || 0,
      tax: transactionData.tax_amount || 0,
      total: transactionData.total_amount,
      paid: transactionData.paid_amount || transactionData.total_amount,
      change: (transactionData.paid_amount || transactionData.total_amount) - transactionData.total_amount,
      paymentMethod: paymentMethods.value.find(pm => pm.id === selectedPaymentMethod.value)?.name || 'Cash'
    }

    await thermalPrinter.printReceipt(receiptData)
    console.log('Receipt printed successfully')
  } catch (error) {
    console.error('Failed to print receipt:', error)
    throw error
  }
}
</script>

<template>
  <div class="min-h-screen max-w-md mx-auto bg-ds-surface text-ds-on-surface font-body flex flex-col ds-motion transition-colors">

    <!-- Contextual Sticky Header -->
    <header class="sticky top-0 z-20 bg-ds-surface border-b border-ds-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
      <div class="flex items-center gap-gutter-md min-w-0">
        <DsButton
          variant="icon"
          size="sm"
          aria-label="Kembali"
          @click="router.back()"
        >
          <span class="material-symbols-outlined text-title-md text-ds-on-surface" aria-hidden="true">arrow_back</span>
        </DsButton>
        <h1 class="font-title text-title-md text-ds-on-surface truncate">Keranjang Pesanan</h1>
      </div>

      <router-link
        to="/customer/menu"
        class="font-label text-label-md text-ds-primary shrink-0 hover:underline"
      >
        + Tambah Menu
      </router-link>
    </header>

    <!-- Main Content -->
    <main class="flex-1 px-page-margin pt-gutter-lg pb-28 flex flex-col gap-section">

      <!-- Empty Cart State -->
      <section v-if="cartStore.cart.length === 0" class="flex-1 flex items-center justify-center py-12">
        <DsCard variant="low" radius="lg" padding="lg" class="w-full text-center flex flex-col items-center gap-gutter-md">
          <div class="w-16 h-16 rounded-full bg-ds-surface-container border border-ds-outline-variant flex items-center justify-center text-ds-primary">
            <span class="material-symbols-outlined text-[32px]" aria-hidden="true">shopping_bag</span>
          </div>
          <div class="space-y-1">
            <h2 class="font-title text-title-md text-ds-on-surface">Keranjang masih kosong</h2>
            <p class="font-body text-body-sm text-ds-on-surface-variant">
              Yuk pilih dimsum hangat favoritmu untuk mulai memesan.
            </p>
          </div>
          <DsButton variant="primary" size="md" to="/customer/menu">
            <span class="material-symbols-outlined text-title-sm" aria-hidden="true">restaurant_menu</span>
            <span>Jelajahi Menu</span>
          </DsButton>
        </DsCard>
      </section>

      <!-- Cart Content -->
      <template v-else>

        <!-- 1. Order Mode & Table Summary -->
        <section aria-label="Mode Pemesanan" class="flex flex-col gap-gutter-sm">
          <!-- Mode Switcher Pill Track -->
          <div class="bg-ds-surface-container p-1 rounded-full border border-ds-outline-variant grid grid-cols-3 gap-1">
            <button
              type="button"
              @click="handleDeliveryTypeSelection('dine_in')"
              class="py-1.5 px-2 rounded-full font-label text-label-md inline-flex items-center justify-center gap-1 transition-colors duration-state-change ease-state-change"
              :class="deliveryType === 'dine_in'
                ? 'bg-ds-surface-lowest text-ds-primary border border-ds-outline-variant'
                : 'text-ds-on-surface-variant hover:text-ds-on-surface'"
            >
              <span class="material-symbols-outlined text-title-sm" aria-hidden="true">table_restaurant</span>
              <span>Dine-in</span>
            </button>

            <button
              type="button"
              @click="handleDeliveryTypeSelection('takeaway')"
              class="py-1.5 px-2 rounded-full font-label text-label-md inline-flex items-center justify-center gap-1 transition-colors duration-state-change ease-state-change"
              :class="deliveryType === 'takeaway'
                ? 'bg-ds-surface-lowest text-ds-primary border border-ds-outline-variant'
                : 'text-ds-on-surface-variant hover:text-ds-on-surface'"
            >
              <span class="material-symbols-outlined text-title-sm" aria-hidden="true">takeout_dining</span>
              <span>Takeaway</span>
            </button>

            <button
              type="button"
              @click="handleDeliveryTypeSelection('delivery')"
              class="py-1.5 px-2 rounded-full font-label text-label-md inline-flex items-center justify-center gap-1 transition-colors duration-state-change ease-state-change"
              :class="deliveryType === 'delivery'
                ? 'bg-ds-surface-lowest text-ds-primary border border-ds-outline-variant'
                : 'text-ds-on-surface-variant/70 hover:text-ds-on-surface'"
            >
              <span class="material-symbols-outlined text-title-sm" aria-hidden="true">delivery_dining</span>
              <span>Delivery</span>
            </button>
          </div>

          <!-- Table / Mode Summary Bar -->
          <DsCard variant="low" radius="md" padding="md" class="flex items-center justify-between gap-gutter-md">
            <div class="flex items-center gap-gutter-md min-w-0">
              <div class="w-9 h-9 rounded-ds bg-ds-surface-lowest border border-ds-outline-variant flex items-center justify-center shrink-0">
                <span class="material-symbols-outlined text-ds-primary text-title-md" aria-hidden="true">
                  {{ deliveryType === 'dine_in' ? 'table_restaurant' : 'takeout_dining' }}
                </span>
              </div>
              <div class="min-w-0">
                <p class="font-title text-title-sm text-ds-on-surface truncate">
                  <template v-if="deliveryType === 'dine_in' && cartStore.hasTable">
                    Dine-in · {{ cartStore.tableName }}
                  </template>
                  <template v-else-if="deliveryType === 'dine_in'">
                    Dine-in · Belum pilih meja
                  </template>
                  <template v-else>
                    Takeaway · Bawa Pulang
                  </template>
                </p>
                <p class="font-body text-body-sm text-ds-on-surface-variant truncate">
                  {{ deliveryType === 'dine_in' ? 'Pesanan diantar langsung ke meja' : 'Ambil di kasir saat pesanan matang' }}
                </p>
              </div>
            </div>

            <DsButton
              variant="secondary"
              size="sm"
              @click="showTableModal = true"
            >
              <span>{{ cartStore.hasTable ? 'Ganti' : 'Pilih Meja' }}</span>
            </DsButton>
          </DsCard>
        </section>

        <!-- 2. Cart Items List -->
        <section aria-label="Daftar Pesanan" class="flex flex-col gap-gutter-md">
          <div class="flex items-center justify-between gap-gutter-sm">
            <h2 class="font-title text-title-md text-ds-on-surface">Daftar Pesanan</h2>
            <span class="font-label text-label-md text-ds-on-surface-variant tabular-nums">
              {{ cartStore.itemCount }} item
            </span>
          </div>

          <div class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant divide-y divide-ds-outline-variant overflow-hidden">
            <article
              v-for="item in cartStore.cart"
              :key="item.cart_id"
              class="p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div class="flex gap-gutter-md items-start">
                <!-- Product Image -->
                <div class="w-16 h-16 rounded-ds overflow-hidden shrink-0 bg-ds-surface-low border border-ds-outline-variant">
                  <LazyImage
                    v-if="item.image"
                    :src="item.image"
                    :alt="item.name"
                    class="w-full h-full object-cover block"
                  />
                  <div
                    v-else
                    class="w-full h-full flex items-center justify-center text-ds-primary/60"
                  >
                    <span class="material-symbols-outlined text-[24px]" aria-hidden="true">ramen_dining</span>
                  </div>
                </div>

                <!-- Details -->
                <div class="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                  <div class="flex items-start justify-between gap-gutter-sm">
                    <h3 class="font-title text-title-sm text-ds-on-surface leading-snug line-clamp-2">
                      {{ item.name }}
                    </h3>
                    <span class="font-label text-label-lg text-ds-primary tabular-nums shrink-0">
                      {{ formatCurrency(item.price * item.quantity) }}
                    </span>
                  </div>

                  <p class="font-body text-body-sm text-ds-on-surface-variant tabular-nums">
                    <span v-if="item.pcs || item.total_quantity">{{ item.pcs || item.total_quantity }} pcs · </span>
                    <span>{{ formatCurrency(item.price) }}</span>
                    <span v-if="item.is_frozen" class="ml-1 text-ds-tertiary font-semibold">· Frozen</span>
                  </p>

                  <p v-if="item.note && editingNoteId !== item.cart_id" class="font-body text-body-sm text-ds-secondary italic truncate">
                    "{{ item.note }}"
                  </p>

                  <div class="pt-gutter-xs flex items-center justify-between gap-gutter-sm">
                    <button
                      type="button"
                      @click="toggleNoteEditor(item.cart_id)"
                      class="font-label text-label-md text-ds-primary inline-flex items-center gap-1 hover:underline"
                    >
                      <span class="material-symbols-outlined text-body-md" aria-hidden="true">edit_note</span>
                      <span>{{ item.note ? 'Ubah catatan' : 'Catatan' }}</span>
                    </button>

                    <!-- Quantity Stepper -->
                    <div class="flex items-center gap-gutter-sm shrink-0">
                      <button
                        type="button"
                        :aria-label="'Kurangi ' + item.name"
                        @click="cartStore.updateQuantity(item.cart_id, item.quantity - 1)"
                        class="w-7 h-7 rounded-full bg-ds-surface-container text-ds-on-surface border border-ds-outline-variant inline-flex items-center justify-center transition-colors duration-state-change ease-state-change hover:bg-ds-surface-high active:scale-90"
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
                        class="w-7 h-7 rounded-full bg-ds-surface-container text-ds-primary border border-ds-outline-variant inline-flex items-center justify-center transition-colors duration-state-change ease-state-change hover:bg-ds-surface-high active:scale-90"
                      >
                        <span class="material-symbols-outlined text-body-md" aria-hidden="true">add</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Inline Note Input -->
              <div v-if="editingNoteId === item.cart_id" class="flex items-center gap-gutter-sm pt-1">
                <input
                  v-model="item.note"
                  type="text"
                  placeholder="Contoh: Saus dipisah, kukus lebih matang..."
                  class="ds-input flex-1 rounded-ds-md bg-ds-surface border border-ds-outline-variant px-gutter-md py-1.5 font-body text-body-sm text-ds-on-surface placeholder:text-ds-on-surface-variant/70 focus:outline-none focus:border-ds-primary focus:ring-1 focus:ring-ds-primary"
                />
                <button
                  type="button"
                  @click="editingNoteId = null"
                  class="shrink-0 px-gutter-md py-1.5 rounded-full bg-ds-primary text-ds-on-primary font-label text-label-sm"
                >
                  Simpan
                </button>
              </div>
            </article>
          </div>
        </section>

        <!-- 3. Guest Contact Info (only when not logged in) -->
        <section v-if="!authStore.isAuthenticated" aria-label="Info Pemesan" class="flex flex-col gap-gutter-md">
          <h2 class="font-title text-title-md text-ds-on-surface">Info Pemesan</h2>
          <DsCard variant="elevated" radius="lg" padding="md" class="flex flex-col gap-gutter-sm">
            <div>
              <label for="guest-name" class="block font-label text-label-sm text-ds-on-surface-variant mb-1">
                Nama (opsional)
              </label>
              <input
                id="guest-name"
                v-model="guestName"
                type="text"
                placeholder="Masukkan nama panggilan"
                class="ds-input w-full rounded-ds-md bg-ds-surface border border-ds-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-ds-on-surface placeholder:text-ds-on-surface-variant/70 focus:outline-none focus:border-ds-primary focus:ring-1 focus:ring-ds-primary"
              />
            </div>

            <div>
              <label for="guest-phone" class="block font-label text-label-sm text-ds-on-surface-variant mb-1">
                No. HP / WhatsApp <span class="text-ds-error">*</span>
              </label>
              <input
                id="guest-phone"
                v-model="guestPhone"
                type="tel"
                required
                placeholder="Contoh: 08123456789"
                class="ds-input w-full rounded-ds-md bg-ds-surface border border-ds-outline px-gutter-md py-gutter-sm font-body text-body-md text-ds-on-surface placeholder:text-ds-on-surface-variant/70 focus:outline-none focus:border-ds-primary focus:ring-1 focus:ring-ds-primary"
              />
            </div>

            <p class="font-body text-body-sm text-ds-on-surface-variant flex items-center gap-1.5 pt-0.5">
              <span class="material-symbols-outlined text-title-sm text-ds-primary shrink-0" aria-hidden="true">info</span>
              <span>Digunakan untuk melacak status pesananmu</span>
            </p>
          </DsCard>
        </section>

        <!-- 4. Metode Pembayaran -->
        <section aria-label="Metode Pembayaran" class="flex flex-col gap-gutter-md">
          <h2 class="font-title text-title-md text-ds-on-surface">Metode Pembayaran</h2>

          <div
            v-if="loading"
            class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant p-gutter-xl text-center"
          >
            <div class="animate-spin w-6 h-6 border-2 border-ds-primary border-t-transparent rounded-full mx-auto mb-2"></div>
            <p class="font-body text-body-sm text-ds-on-surface-variant">Memuat metode pembayaran...</p>
          </div>

          <div
            v-else-if="paymentMethods.length > 0"
            class="bg-ds-surface-lowest rounded-ds-lg border border-ds-outline-variant divide-y divide-ds-outline-variant overflow-hidden"
          >
            <button
              v-for="method in paymentMethods"
              :key="method.id"
              type="button"
              @click="handlePaymentSelection(method)"
              class="w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left transition-colors duration-state-change ease-state-change"
              :class="isMethodSelected(method) ? 'bg-ds-surface-low' : 'hover:bg-ds-surface-low/60'"
            >
              <div class="flex items-center gap-gutter-md min-w-0">
                <!-- Radio Indicator -->
                <span
                  class="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors"
                  :class="isMethodSelected(method) ? 'border-ds-primary' : 'border-ds-outline'"
                >
                  <span
                    v-if="isMethodSelected(method)"
                    class="w-2 h-2 rounded-full bg-ds-primary"
                  ></span>
                </span>

                <div class="min-w-0">
                  <p class="font-title text-title-sm text-ds-on-surface truncate">
                    {{ method.name }}
                  </p>
                  <p class="font-body text-body-sm text-ds-on-surface-variant truncate">
                    {{ getPaymentSubtitle(method) }}
                  </p>
                </div>
              </div>

              <span
                class="material-symbols-outlined text-headline-md shrink-0"
                :class="isMethodSelected(method) ? 'text-ds-primary' : 'text-ds-on-surface-variant'"
                aria-hidden="true"
              >{{ getPaymentMaterialIcon(method) }}</span>
            </button>
          </div>

          <DsCard v-else variant="low" radius="lg" padding="md" class="text-center">
            <p class="font-body text-body-sm text-ds-on-surface-variant">
              Metode pembayaran belum tersedia.
            </p>
          </DsCard>
        </section>

        <!-- 5. QR Code Display (for QRIS payment with QR image) -->
        <section v-if="selectedQrisMethod" aria-label="Scan QR Code" class="flex flex-col gap-gutter-md">
          <h2 class="font-title text-title-md text-ds-on-surface">Scan QRIS</h2>
          <DsCard variant="elevated" radius="lg" padding="lg" class="text-center flex flex-col items-center gap-gutter-md">
            <div class="bg-white rounded-ds-md p-gutter-md border border-ds-outline-variant">
              <img
                :src="`${STORAGE_BASE_URL}/${selectedQrisMethod.qr_code_image}`"
                alt="QR Code Pembayaran"
                class="w-48 h-48 object-contain mx-auto block"
              />
            </div>

            <div class="space-y-2 w-full">
              <p class="font-title text-title-sm text-ds-on-surface">
                {{ selectedQrisMethod.name }}
              </p>
              <div class="bg-ds-surface-low border border-ds-outline-variant rounded-ds-md p-gutter-md text-left flex items-start gap-gutter-sm">
                <span class="material-symbols-outlined text-ds-primary text-title-md shrink-0 mt-0.5" aria-hidden="true">info</span>
                <p class="font-body text-body-sm text-ds-on-surface-variant leading-relaxed">
                  Scan QR code dengan aplikasi mobile banking atau e-wallet Anda, lalu klik <strong>Pesan Sekarang</strong> setelah transfer berhasil.
                </p>
              </div>
            </div>
          </DsCard>
        </section>

        <!-- 6. Ringkasan Pembayaran -->
        <section aria-label="Ringkasan Pembayaran">
          <DsCard variant="elevated" radius="lg" padding="md" class="flex flex-col gap-gutter-sm">
            <div class="flex items-center justify-between gap-gutter-sm">
              <span class="font-body text-body-md text-ds-on-surface-variant">Subtotal Pesanan</span>
              <span class="font-body text-body-md text-ds-on-surface tabular-nums">
                {{ formatCurrency(cartStore.subtotal) }}
              </span>
            </div>
            <div class="flex items-center justify-between gap-gutter-sm">
              <span class="font-body text-body-md text-ds-on-surface-variant">Biaya Layanan</span>
              <span class="font-label text-label-md text-emerald-700 dark:text-emerald-400">Gratis</span>
            </div>
            <div class="pt-gutter-sm border-t border-ds-outline-variant flex items-center justify-between gap-gutter-sm">
              <span class="font-title text-title-md text-ds-on-surface">Total Bayar</span>
              <span class="font-title text-headline-md text-ds-primary tabular-nums">
                {{ formatCurrency(cartStore.subtotal) }}
              </span>
            </div>
          </DsCard>
        </section>

      </template>
    </main>

    <!-- Sticky Bottom Checkout Bar (covers dock cleanly on Cart page) -->
    <footer
      v-if="cartStore.cart.length > 0"
      class="fixed bottom-0 inset-x-0 z-50 bg-ds-surface-lowest border-t border-ds-outline-variant"
      style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom));"
    >
      <div class="max-w-md mx-auto px-page-margin pt-gutter-md flex items-center justify-between gap-gutter-md">
        <div class="flex flex-col min-w-0">
          <span class="font-body text-body-sm text-ds-on-surface-variant">Total Bayar</span>
          <span class="font-title text-headline-md text-ds-on-surface tabular-nums truncate">
            {{ formatCurrency(cartStore.subtotal) }}
          </span>
        </div>

        <button
          type="button"
          @click="handleCheckout"
          :disabled="processing || !selectedPaymentMethod"
          class="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-ds-primary text-ds-on-primary font-label text-label-lg transition-all duration-state-change ease-state-change hover:bg-ds-primary-container active:scale-95 disabled:opacity-55 disabled:pointer-events-none shrink-0"
        >
          <span
            v-if="processing"
            class="animate-spin w-4 h-4 border-2 border-ds-on-primary border-t-transparent rounded-full"
          ></span>
          <span>{{ processing ? 'Memproses...' : 'Pesan Sekarang' }}</span>
        </button>
      </div>
    </footer>

    <!-- Table Selection Modal -->
    <div
      v-if="showTableModal"
      class="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-[200] overscroll-none"
      @click="closeTableModal"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilih Meja"
        @click.stop
        class="bg-ds-surface text-ds-on-surface rounded-t-ds-xl sm:rounded-ds-xl border border-ds-outline-variant w-full max-w-md overflow-hidden flex flex-col max-h-[82vh] animate-slide-up"
      >
        <!-- Modal Header -->
        <header class="px-page-margin py-gutter-md border-b border-ds-outline-variant flex items-center justify-between gap-gutter-md shrink-0">
          <div>
            <h2 class="font-title text-title-md text-ds-on-surface">Pilih Meja</h2>
            <p class="font-body text-body-sm text-ds-on-surface-variant">Pilih meja untuk pesanan dine-in</p>
          </div>
          <DsButton variant="icon" size="sm" aria-label="Tutup" @click="closeTableModal">
            <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </DsButton>
        </header>

        <!-- Modal Content -->
        <div class="p-page-margin overflow-y-auto overscroll-contain flex-1">
          <div v-if="loadingTables" class="flex items-center justify-center py-12 gap-gutter-sm text-ds-on-surface-variant">
            <span class="animate-spin w-5 h-5 border-2 border-ds-primary border-t-transparent rounded-full"></span>
            <span class="font-body text-body-sm">Memuat daftar meja...</span>
          </div>

          <div v-else-if="tables.length > 0" class="grid grid-cols-2 gap-gutter-md">
            <button
              v-for="table in tables"
              :key="table.id"
              type="button"
              @click="selectTable(table)"
              class="relative p-gutter-md rounded-ds-lg border flex flex-col items-center gap-gutter-sm transition-colors duration-state-change ease-state-change active:scale-95"
              :class="selectedTable?.id === table.id
                ? 'border-ds-primary bg-ds-surface-container'
                : 'border-ds-outline-variant bg-ds-surface-lowest hover:bg-ds-surface-low'"
            >
              <div
                class="w-11 h-11 rounded-ds-md flex items-center justify-center border border-ds-outline-variant"
                :class="selectedTable?.id === table.id
                  ? 'bg-ds-primary text-ds-on-primary border-ds-primary'
                  : 'bg-ds-surface-low text-ds-primary'"
              >
                <span class="material-symbols-outlined text-headline-md" aria-hidden="true">table_restaurant</span>
              </div>

              <div class="text-center">
                <h3 class="font-title text-title-sm text-ds-on-surface">{{ table.name }}</h3>
                <p class="font-body text-body-sm text-ds-on-surface-variant tabular-nums">
                  {{ table.capacity || 4 }} kursi ·
                  <span :class="table.status === 'available' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-ds-primary font-semibold'">
                    {{ table.status === 'available' ? 'Tersedia' : 'Aktif' }}
                  </span>
                </p>
              </div>
            </button>
          </div>

          <div v-else class="text-center py-12 flex flex-col items-center gap-gutter-sm">
            <div class="w-14 h-14 rounded-full bg-ds-surface-container border border-ds-outline-variant flex items-center justify-center text-ds-on-surface-variant">
              <span class="material-symbols-outlined text-[28px]" aria-hidden="true">table_restaurant</span>
            </div>
            <h3 class="font-title text-title-sm text-ds-on-surface">Tidak Ada Meja Tersedia</h3>
            <p class="font-body text-body-sm text-ds-on-surface-variant">Semua meja sedang terisi saat ini.</p>
          </div>
        </div>

        <!-- Modal Footer -->
        <footer class="px-page-margin py-gutter-md border-t border-ds-outline-variant bg-ds-surface-lowest flex gap-gutter-sm shrink-0">
          <DsButton variant="secondary" size="md" class="flex-1" @click="closeTableModal">
            <span>Batal</span>
          </DsButton>
          <DsButton
            v-if="selectedTable"
            variant="primary"
            size="md"
            class="flex-[2]"
            @click="selectTable(selectedTable)"
          >
            <span>Pilih {{ selectedTable.name }}</span>
          </DsButton>
        </footer>
      </div>
    </div>

    <!-- Transfer Bank List Modal -->
    <div
      v-if="showTransferModal"
      class="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-[200] overscroll-none animate-fade-in"
      @click="showTransferModal = false"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilih Bank Transfer"
        @click.stop
        class="bg-ds-surface text-ds-on-surface rounded-t-ds-xl sm:rounded-ds-xl border border-ds-outline-variant w-full max-w-md overflow-hidden animate-slide-up max-h-[78vh] flex flex-col"
      >
        <!-- Header -->
        <header class="px-page-margin py-gutter-md border-b border-ds-outline-variant flex items-center justify-between gap-gutter-md shrink-0">
          <div class="flex items-center gap-gutter-md min-w-0">
            <DsButton variant="icon" size="sm" aria-label="Kembali" @click="showTransferModal = false">
              <span class="material-symbols-outlined text-title-md text-ds-on-surface" aria-hidden="true">arrow_back</span>
            </DsButton>
            <h2 class="font-title text-title-md text-ds-on-surface truncate">Pilih Bank Transfer</h2>
          </div>
          <DsButton variant="icon" size="sm" aria-label="Tutup" @click="showTransferModal = false">
            <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </DsButton>
        </header>

        <!-- Bank List -->
        <div class="flex-1 overflow-y-auto overscroll-contain p-page-margin flex flex-col gap-gutter-sm">
          <button
            v-for="bank in transferMethods"
            :key="bank.id"
            type="button"
            @click="selectTransferBank(bank)"
            class="w-full rounded-ds-lg p-gutter-md border flex items-center justify-between gap-gutter-md text-left transition-colors duration-state-change ease-state-change active:scale-[0.99]"
            :class="selectedTransferMethod?.id === bank.id
              ? 'border-ds-primary bg-ds-surface-container'
              : 'border-ds-outline-variant bg-ds-surface-lowest hover:bg-ds-surface-low'"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-gutter-xs mb-0.5">
                <h3 class="font-title text-title-sm text-ds-on-surface truncate">
                  {{ bank.name }}
                </h3>
                <span
                  v-if="selectedTransferMethod?.id === bank.id"
                  class="material-symbols-outlined ms-filled text-title-sm text-ds-primary shrink-0"
                  aria-hidden="true"
                >check_circle</span>
              </div>
              <div class="flex items-center gap-gutter-xs flex-wrap">
                <span class="font-mono text-mono-sm text-ds-on-surface tabular-nums">
                  {{ bank.account_number }}
                </span>
                <span v-if="bank.account_name" class="font-body text-body-sm text-ds-on-surface-variant truncate">
                  · {{ bank.account_name }}
                </span>
              </div>
            </div>

            <button
              type="button"
              :aria-label="'Salin nomor rekening ' + bank.name"
              @click.stop="copyToClipboard(bank.account_number, 'Nomor rekening')"
              class="shrink-0 w-9 h-9 rounded-full bg-ds-surface-container text-ds-primary border border-ds-outline-variant inline-flex items-center justify-center hover:bg-ds-surface-high active:scale-90 transition-transform"
            >
              <span class="material-symbols-outlined text-title-sm" aria-hidden="true">content_copy</span>
            </button>
          </button>

          <div v-if="transferMethods.length === 0" class="text-center py-8">
            <span class="material-symbols-outlined text-[32px] text-ds-on-surface-variant/50 mb-1" aria-hidden="true">account_balance</span>
            <p class="font-body text-body-sm text-ds-on-surface-variant">Tidak ada rekening bank tersedia.</p>
          </div>
        </div>

        <!-- Footer Button -->
        <footer v-if="selectedTransferMethod" class="p-page-margin border-t border-ds-outline-variant bg-ds-surface-lowest shrink-0">
          <DsButton variant="primary" size="md" class="w-full py-gutter-md" @click="showTransferModal = false">
            <span>Lanjutkan dengan {{ selectedTransferMethod.name }}</span>
          </DsButton>
        </footer>
      </div>
    </div>

  </div>
</template>

<style scoped>
@keyframes slide-up {
  from {
    transform: translateY(100%);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.animate-slide-up {
  animation: slide-up 220ms cubic-bezier(0.2, 0, 0, 1);
}

.animate-fade-in {
  animation: fade-in 200ms ease-out;
}
</style>
