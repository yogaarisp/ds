<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useCartStore } from '@/stores/cart'
import { useAuthStore } from '@/stores/auth'
import { tableApi } from '@/api'
import jsQR from 'jsqr'
import DsButton from '@/components/customer/DsButton.vue'
import DsCard from '@/components/customer/DsCard.vue'

const router = useRouter()
const cartStore = useCartStore()
const authStore = useAuthStore()

const selectedMode = ref('dinein') // 'dinein' | 'takeaway'
const tables = ref([])
const selectedTable = ref(null)
const loadingTables = ref(false)

// QR Scanner / Manual Code Input
const qrCodeInput = ref('')
const checkingCode = ref(false)
const codeError = ref('')
const codeSuccess = ref('')
const showScanner = ref(false)
const scannerError = ref('')
const videoRef = ref(null)
const qrFileInputRef = ref(null)
const decodingFile = ref(false)
let mediaStream = null
let scanTimer = null
let scanCanvas = null
let scanContext = null

const availableCount = computed(() => {
  return tables.value.filter(t => t.status !== 'occupied').length
})

const canConfirm = computed(() => {
  if (selectedMode.value === 'takeaway') return true
  return !!selectedTable.value
})

const confirmLabel = computed(() => {
  if (selectedMode.value === 'takeaway') return 'Konfirmasi · Takeaway'
  if (selectedTable.value) return `Konfirmasi · ${selectedTable.value.name}`
  return 'Pilih Meja Dulu'
})

onMounted(async () => {
  if (cartStore.hasTable) {
    selectedMode.value = 'dinein'
    selectedTable.value = {
      code: cartStore.tableCode,
      name: cartStore.tableName || cartStore.tableCode,
    }
  }

  // Only call /tables (sanctum-protected) when authenticated so guests don't get 401
  if (authStore.isAuthenticated) {
    await fetchTables()
  }
})

onUnmounted(() => {
  stopCamera()
})

async function fetchTables() {
  loadingTables.value = true
  try {
    const response = await tableApi.getAll()
    tables.value = Array.isArray(response.data) ? response.data : (response.data?.data || [])
    if (cartStore.hasTable) {
      const matched = tables.value.find(t => t.code === cartStore.tableCode)
      if (matched) selectedTable.value = matched
    }
  } catch (error) {
    console.error('Failed to fetch tables:', error)
    tables.value = []
  } finally {
    loadingTables.value = false
  }
}

function getShortTableLabel(table) {
  const name = String(table?.name || table?.code || '').trim()
  const match = name.match(/(\d+)/)
  if (match) return match[1].padStart(2, '0')
  return name.slice(0, 4).toUpperCase()
}

function extractTableCode(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed)
      const q = url.searchParams.get('table')
      if (q) return q.trim()
    }
  } catch (_) {}
  const match = trimmed.match(/[?&]table=([^&]+)/i)
  if (match) return decodeURIComponent(match[1]).trim()
  return trimmed
}

async function lookupTableByCode(rawInput) {
  codeError.value = ''
  codeSuccess.value = ''
  const code = extractTableCode(rawInput ?? qrCodeInput.value)
  if (!code) {
    codeError.value = 'Masukkan kode meja terlebih dahulu.'
    return
  }

  checkingCode.value = true
  try {
    const response = await tableApi.findByCode(code)
    if (response.data && response.data.code) {
      selectedTable.value = response.data
      selectedMode.value = 'dinein'
      qrCodeInput.value = response.data.code
      codeSuccess.value = `${response.data.name} ditemukan dan siap dipilih.`
      stopCamera()
    } else {
      codeError.value = 'Kode meja tidak ditemukan.'
    }
  } catch (error) {
    codeError.value = error.response?.data?.message || 'Kode meja tidak ditemukan. Periksa kembali stiker QR.'
  } finally {
    checkingCode.value = false
  }
}

async function startCamera() {
  scannerError.value = ''
  codeError.value = ''
  codeSuccess.value = ''

  if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    scannerError.value = 'Akses kamera live memerlukan HTTPS atau localhost. Kamu bisa pakai tombol "Foto / Upload QR" atau ketik kode meja di bawah.'
    return
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    scannerError.value = 'Kamera tidak tersedia di browser ini. Silakan pakai tombol "Foto / Upload QR" atau masukkan kode meja di bawah.'
    return
  }

  try {
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
    } catch (firstErr) {
      if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'NotFoundError') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        })
      } else {
        throw firstErr
      }
    }

    mediaStream = stream
    showScanner.value = true
    await nextTick()

    const video = videoRef.value
    if (!video) {
      stopCamera()
      return
    }

    video.srcObject = stream
    await video.play()

    if (!scanCanvas) {
      scanCanvas = document.createElement('canvas')
      scanContext = scanCanvas.getContext('2d', { willReadFrequently: true })
    }

    let isDecoding = false
    scanTimer = setInterval(async () => {
      if (!showScanner.value || !videoRef.value || isDecoding) return
      const v = videoRef.value
      if (v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return

      isDecoding = true
      try {
        // Scale down slightly for fast mobile/desktop decoding
        const maxWidth = 640
        const scale = v.videoWidth > maxWidth ? maxWidth / v.videoWidth : 1
        const width = Math.round(v.videoWidth * scale)
        const height = Math.round(v.videoHeight * scale)

        if (scanCanvas.width !== width || scanCanvas.height !== height) {
          scanCanvas.width = width
          scanCanvas.height = height
        }

        scanContext.drawImage(v, 0, 0, width, height)
        const imageData = scanContext.getImageData(0, 0, width, height)
        const decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' })

        if (decoded && decoded.data) {
          stopCamera()
          await lookupTableByCode(decoded.data)
        }
      } catch (err) {
        console.error('QR decode error:', err)
      } finally {
        isDecoding = false
      }
    }, 180)
  } catch (err) {
    stopCamera()
    const errName = err?.name || ''
    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      scannerError.value = 'Izin kamera ditolak browser. Aktifkan izin kamera di address bar atau pakai tombol "Foto / Upload QR".'
    } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      scannerError.value = 'Kamera tidak ditemukan di perangkat ini. Pakai tombol "Foto / Upload QR" atau ketik kode meja di bawah.'
    } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
      scannerError.value = 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.'
    } else {
      scannerError.value = 'Gagal membuka kamera. Kamu tetap bisa pakai tombol "Foto / Upload QR" atau ketik kode meja di bawah.'
    }
  }
}

function triggerFileUpload() {
  scannerError.value = ''
  codeError.value = ''
  if (qrFileInputRef.value) {
    qrFileInputRef.value.value = ''
    qrFileInputRef.value.click()
  }
}

async function handleQrFileChange(event) {
  const file = event.target?.files?.[0]
  if (!file) return

  scannerError.value = ''
  codeError.value = ''
  codeSuccess.value = ''
  decodingFile.value = true

  try {
    const objectUrl = URL.createObjectURL(file)
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = objectUrl
      })

      const maxDim = 1280
      const largest = Math.max(img.width, img.height)
      const scale = largest > maxDim ? maxDim / largest : 1
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0, width, height)
      const imageData = ctx.getImageData(0, 0, width, height)
      const decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' })

      if (decoded && decoded.data) {
        await lookupTableByCode(decoded.data)
      } else {
        codeError.value = 'Kode QR tidak terbaca dari gambar. Pastikan gambar jelas, terang, dan tidak terpotong.'
      }
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch (err) {
    console.error('Failed to decode QR image:', err)
    codeError.value = 'Gagal membaca gambar QR. Coba ulangi atau ketik kode meja di bawah.'
  } finally {
    decodingFile.value = false
  }
}

function stopCamera() {
  showScanner.value = false
  if (scanTimer) {
    clearInterval(scanTimer)
    scanTimer = null
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop())
    mediaStream = null
  }
  if (videoRef.value) {
    videoRef.value.srcObject = null
  }
}

function selectMode(mode) {
  selectedMode.value = mode
  if (mode === 'takeaway') {
    stopCamera()
  }
}

function pickTable(table) {
  if (table.status === 'occupied') return
  selectedTable.value = table
  codeError.value = ''
  codeSuccess.value = ''
}

function handleConfirm() {
  if (selectedMode.value === 'takeaway') {
    cartStore.clearTable()
  } else if (selectedTable.value?.code) {
    cartStore.setTable(selectedTable.value.code, selectedTable.value.name || selectedTable.value.code)
    cartStore.setTableExpiry(Date.now() + 45 * 60 * 1000)
  } else {
    return
  }

  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/customer/home')
  }
}

function goBack() {
  stopCamera()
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
      <h1 class="font-title text-title-md text-ds-on-surface truncate">Pilih Mode &amp; Meja</h1>
    </header>

    <!-- Main Content -->
    <main class="flex-1 px-page-margin pt-gutter-lg pb-28 flex flex-col gap-section">

      <!-- 1. Mode Selection: Dine-in vs Takeaway -->
      <section aria-label="Pilih Mode Pesanan" class="flex flex-col gap-gutter-md">
        <h2 class="font-title text-title-md text-ds-on-surface">Mau makan di mana?</h2>

        <div class="grid grid-cols-2 gap-gutter-md items-stretch">
          <button
            type="button"
            :aria-pressed="selectedMode === 'dinein'"
            @click="selectMode('dinein')"
            class="h-full text-left p-gutter-md rounded-ds-lg bg-ds-surface-lowest flex flex-col gap-gutter-xs transition-colors duration-state-change ease-state-change"
            :class="selectedMode === 'dinein'
              ? 'border-2 border-ds-primary'
              : 'border border-ds-outline-variant hover:bg-ds-surface-low'"
          >
            <div class="flex items-center justify-between gap-gutter-xs">
              <span
                class="material-symbols-outlined text-headline-md"
                :class="selectedMode === 'dinein' ? 'text-ds-primary' : 'text-ds-on-surface-variant'"
                aria-hidden="true"
              >table_restaurant</span>
              <span
                v-if="selectedMode === 'dinein'"
                class="material-symbols-outlined ms-filled text-ds-primary text-title-md"
                aria-hidden="true"
              >check_circle</span>
            </div>
            <p class="font-title text-title-sm text-ds-on-surface pt-gutter-xs">Dine-in</p>
            <p class="font-body text-body-sm text-ds-on-surface-variant">Antar langsung ke meja</p>
          </button>

          <button
            type="button"
            :aria-pressed="selectedMode === 'takeaway'"
            @click="selectMode('takeaway')"
            class="h-full text-left p-gutter-md rounded-ds-lg bg-ds-surface-lowest flex flex-col gap-gutter-xs transition-colors duration-state-change ease-state-change"
            :class="selectedMode === 'takeaway'
              ? 'border-2 border-ds-primary'
              : 'border border-ds-outline-variant hover:bg-ds-surface-low'"
          >
            <div class="flex items-center justify-between gap-gutter-xs">
              <span
                class="material-symbols-outlined text-headline-md"
                :class="selectedMode === 'takeaway' ? 'text-ds-primary' : 'text-ds-on-surface-variant'"
                aria-hidden="true"
              >takeout_dining</span>
              <span
                v-if="selectedMode === 'takeaway'"
                class="material-symbols-outlined ms-filled text-ds-primary text-title-md"
                aria-hidden="true"
              >check_circle</span>
            </div>
            <p class="font-title text-title-sm text-ds-on-surface pt-gutter-xs">Takeaway</p>
            <p class="font-body text-body-sm text-ds-on-surface-variant">Ambil di kasir saat siap</p>
          </button>
        </div>
      </section>

      <!-- 2. Dine-in Panel (QR Scanner + Manual Code + Table Grid) -->
      <div v-if="selectedMode === 'dinein'" class="flex flex-col gap-section">

        <!-- Scan QR Meja Card -->
        <section aria-label="Scan QR Meja">
          <div class="bg-ds-inverse-surface text-ds-inverse-on-surface rounded-ds-lg p-gutter-lg flex flex-col items-center text-center gap-gutter-md">
            <!-- Camera Preview when Active -->
            <div
              v-if="showScanner"
              class="w-full max-w-[260px] aspect-square rounded-ds-lg overflow-hidden border-2 border-ds-inverse-primary bg-black relative"
            >
              <video ref="videoRef" playsinline autoplay muted class="w-full h-full object-cover"></video>
              <div class="pointer-events-none absolute inset-6 border-2 border-dashed border-ds-inverse-primary/80 rounded-ds-md"></div>
              <button
                type="button"
                @click="stopCamera"
                class="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center"
                aria-label="Tutup kamera"
              >
                <span class="material-symbols-outlined text-title-sm" aria-hidden="true">close</span>
              </button>
            </div>

            <!-- Dashed QR Placeholder Frame -->
            <div
              v-else
              class="w-28 h-28 rounded-ds-lg border-2 border-dashed border-ds-inverse-primary flex items-center justify-center"
            >
              <span class="material-symbols-outlined text-ds-inverse-primary text-display-lg" aria-hidden="true">qr_code_scanner</span>
            </div>

            <div class="flex flex-col gap-gutter-xs">
              <h3 class="font-title text-title-md text-ds-inverse-on-surface">Scan QR di Meja</h3>
              <p class="font-body text-body-sm text-ds-inverse-on-surface/90">
                {{ showScanner
                  ? 'Arahkan stiker QR meja tepat di dalam kotak pemindai.'
                  : 'Arahkan kamera ke stiker QR di sudut meja untuk mengisi nomor meja otomatis.' }}
              </p>
            </div>

            <div class="flex items-center justify-center gap-gutter-sm flex-wrap">
              <button
                v-if="!showScanner"
                type="button"
                @click="startCamera"
                class="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-ds-primary-container text-ds-on-primary-container font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-ds-primary active:scale-95"
              >
                <span class="material-symbols-outlined text-title-sm" aria-hidden="true">photo_camera</span>
                <span>Buka Kamera Scan</span>
              </button>

              <button
                v-else
                type="button"
                @click="stopCamera"
                class="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-ds-inverse-on-surface/15 text-ds-inverse-on-surface border border-ds-inverse-on-surface/30 font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-ds-inverse-on-surface/25 active:scale-95"
              >
                <span class="material-symbols-outlined text-title-sm" aria-hidden="true">videocam_off</span>
                <span>Tutup Kamera</span>
              </button>

              <button
                type="button"
                :disabled="decodingFile"
                @click="triggerFileUpload"
                class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-ds-inverse-on-surface/10 text-ds-inverse-on-surface border border-ds-inverse-on-surface/25 font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-ds-inverse-on-surface/20 active:scale-95 disabled:opacity-50"
              >
                <span class="material-symbols-outlined text-title-sm" aria-hidden="true">upload_file</span>
                <span>{{ decodingFile ? 'Membaca...' : 'Foto / Upload QR' }}</span>
              </button>

              <input
                ref="qrFileInputRef"
                type="file"
                accept="image/*"
                capture="environment"
                class="hidden"
                @change="handleQrFileChange"
              />
            </div>

            <p v-if="scannerError" class="font-body text-body-sm text-ds-inverse-primary">
              {{ scannerError }}
            </p>

            <!-- Manual QR Code Lookup -->
            <form
              @submit.prevent="lookupTableByCode()"
              class="w-full pt-gutter-sm border-t border-ds-inverse-on-surface/15 flex items-center gap-gutter-sm"
            >
              <input
                v-model="qrCodeInput"
                type="text"
                placeholder="Atau ketik kode meja (mis. M01)"
                class="ds-input flex-1 min-w-0 rounded-full bg-ds-surface-lowest/10 border border-ds-inverse-on-surface/30 px-gutter-md py-gutter-sm font-mono text-mono-sm text-ds-inverse-on-surface placeholder:text-ds-inverse-on-surface/60 focus:outline-none focus:border-ds-inverse-primary"
              />
              <button
                type="submit"
                :disabled="checkingCode || !qrCodeInput.trim()"
                class="shrink-0 px-gutter-md py-gutter-sm rounded-full bg-ds-inverse-on-surface text-ds-inverse-surface font-label text-label-md disabled:opacity-50"
              >
                {{ checkingCode ? '...' : 'Cari' }}
              </button>
            </form>

            <p v-if="codeError" class="font-body text-body-sm text-ds-error-container">
              {{ codeError }}
            </p>
            <p v-if="codeSuccess" class="font-body text-body-sm text-emerald-300 flex items-center gap-1">
              <span class="material-symbols-outlined ms-filled text-title-sm" aria-hidden="true">check_circle</span>
              <span>{{ codeSuccess }}</span>
            </p>
          </div>
        </section>

        <!-- Manual Table Grid (Loaded for Authenticated Users) -->
        <section v-if="authStore.isAuthenticated" aria-label="Pilih Nomor Meja" class="flex flex-col gap-gutter-md">
          <div class="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 class="font-title text-title-md text-ds-on-surface">Atau Pilih Nomor Meja</h3>
              <p class="font-body text-body-sm text-ds-on-surface-variant">Pilih meja yang tersedia</p>
            </div>
            <span v-if="!loadingTables" class="font-label text-label-md text-ds-primary tabular-nums shrink-0">
              {{ availableCount }} tersedia
            </span>
          </div>

          <div v-if="loadingTables" class="grid grid-cols-4 gap-gutter-sm">
            <div v-for="i in 8" :key="i" class="h-12 rounded-ds-md bg-ds-surface-high border border-ds-outline-variant animate-pulse"></div>
          </div>

          <template v-else-if="tables.length > 0">
            <div class="grid grid-cols-4 gap-gutter-sm">
              <button
                v-for="table in tables"
                :key="table.id"
                type="button"
                :disabled="table.status === 'occupied'"
                :aria-pressed="selectedTable?.code === table.code"
                :title="table.name"
                @click="pickTable(table)"
                class="py-gutter-md rounded-ds-md border font-mono text-mono-sm transition-colors duration-state-change ease-state-change tabular-nums"
                :class="table.status === 'occupied'
                  ? 'bg-ds-surface-highest border-ds-outline-variant text-ds-on-surface-variant line-through cursor-not-allowed'
                  : selectedTable?.code === table.code
                    ? 'bg-ds-primary text-ds-on-primary border-ds-primary'
                    : 'bg-ds-surface-lowest border-ds-outline-variant text-ds-on-surface hover:bg-ds-surface-low'"
              >
                {{ getShortTableLabel(table) }}
              </button>
            </div>

            <div class="flex items-center gap-gutter-lg pt-gutter-xs flex-wrap">
              <div class="flex items-center gap-gutter-xs">
                <span class="w-3 h-3 rounded-ds-sm bg-ds-surface-lowest border border-ds-outline-variant inline-block"></span>
                <span class="font-body text-body-sm text-ds-on-surface-variant">Tersedia</span>
              </div>
              <div class="flex items-center gap-gutter-xs">
                <span class="w-3 h-3 rounded-ds-sm bg-ds-primary inline-block"></span>
                <span class="font-body text-body-sm text-ds-on-surface-variant">Dipilih</span>
              </div>
              <div class="flex items-center gap-gutter-xs">
                <span class="w-3 h-3 rounded-ds-sm bg-ds-surface-highest border border-ds-outline-variant inline-block"></span>
                <span class="font-body text-body-sm text-ds-on-surface-variant">Terisi</span>
              </div>
            </div>
          </template>

          <DsCard v-else variant="low" radius="lg" padding="md" class="text-center">
            <p class="font-body text-body-sm text-ds-on-surface-variant">
              Daftar meja belum tersedia. Gunakan pemindai QR atau ketik kode meja di atas.
            </p>
          </DsCard>
        </section>

        <!-- Guest Hint for Manual Table Selection -->
        <section v-else-if="selectedTable" aria-label="Meja Terpilih">
          <DsCard variant="low" radius="md" padding="md" class="flex items-center gap-gutter-md">
            <div class="w-10 h-10 rounded-ds bg-ds-primary text-ds-on-primary flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-title-md" aria-hidden="true">table_restaurant</span>
            </div>
            <div class="min-w-0">
              <p class="font-title text-title-sm text-ds-on-surface truncate">{{ selectedTable.name }}</p>
              <p class="font-body text-body-sm text-ds-on-surface-variant truncate">Kode: <span class="font-mono">{{ selectedTable.code }}</span></p>
            </div>
          </DsCard>
        </section>

      </div>

      <!-- 3. Takeaway Info Panel -->
      <section v-else aria-label="Info Takeaway">
        <DsCard variant="low" radius="lg" padding="lg" class="flex items-start gap-gutter-md">
          <span class="material-symbols-outlined text-ds-primary text-headline-md shrink-0" aria-hidden="true">storefront</span>
          <div class="flex flex-col gap-gutter-xs">
            <h3 class="font-title text-title-sm text-ds-on-surface">Ambil Langsung di Kasir</h3>
            <p class="font-body text-body-sm text-ds-on-surface-variant leading-relaxed">
              Pesanan dikemas rapi dengan kotak tahan panas dan chili oil terpisah. Kamu akan mendapat info saat pesanan siap diambil.
            </p>
          </div>
        </DsCard>
      </section>

    </main>

    <!-- Sticky Bottom Confirm Bar -->
    <footer
      class="fixed bottom-0 inset-x-0 z-50 bg-ds-surface-lowest border-t border-ds-outline-variant"
      style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom));"
    >
      <div class="max-w-md mx-auto px-page-margin pt-gutter-md">
        <button
          type="button"
          :disabled="!canConfirm"
          @click="handleConfirm"
          class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-ds-primary text-ds-on-primary font-label text-label-lg transition-all duration-state-change ease-state-change hover:bg-ds-primary-container active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
        >
          <span>{{ confirmLabel }}</span>
        </button>
      </div>
    </footer>

  </div>
</template>
