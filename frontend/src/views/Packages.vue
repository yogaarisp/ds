<script setup>
import { ref, onMounted, computed } from 'vue'
import { packageApi, productApi, customerTypeApi } from '../api'
import { STORAGE_BASE_URL } from '../api'

const packages = ref([])
const products = ref([])
const customerTypes = ref([])
const loading = ref(false)
const showPackageModal = ref(false)
const showCombinationModal = ref(false)
const showPriceSettingsModal = ref(false)
const editingPackage = ref(null)
const editingCombination = ref(null)
const selectedPackage = ref(null)

const searchQuery = ref('')
const filteredPackages = computed(() => {
  if (!searchQuery.value) return packages.value
  const query = searchQuery.value.toLowerCase()
  return packages.value.filter(pkg => 
    (pkg.name && pkg.name.toLowerCase().includes(query)) || 
    (pkg.code && pkg.code.toLowerCase().includes(query))
  )
})

const packageForm = ref({
  name: '',
  code: '',
  type: 'bundle',
  total_quantity: 10,
  variant_count: 2,
  image: null,
  is_active: true
})
const imageFile = ref(null)
const imagePreview = ref(null)

const combinationImageFile = ref(null)
const combinationImagePreview = ref(null)

const combinationForm = ref({
  name: '',
  base_price: '',
  items: [],
})

const priceSettingsForm = ref({
  discounts: {} // format: { customer_type_id: amount }
})

// ── Combination-level discount override ──────────────────────────────────────
const showCombinationPriceModal = ref(false)
const selectedCombination = ref(null)
const combinationPriceForm = ref({
  discounts: {} // format: { customer_type_id: amount }
})

onMounted(() => {
  loadData()
})

async function loadData() {
  loading.value = true
  try {
    const [packagesRes, productsRes, customerTypesRes] = await Promise.all([
      packageApi.getAll(),
      productApi.getAll({ active: true }),
      customerTypeApi.getAll()
    ])
    packages.value = packagesRes.data
    products.value = productsRes.data
    customerTypes.value = customerTypesRes.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

function openPackageModal(pkg = null) {
  editingPackage.value = pkg
  if (pkg) {
    packageForm.value = { ...pkg, image: null, is_active: Boolean(pkg.is_active) }
    imagePreview.value = pkg.image ? `${STORAGE_BASE_URL}/${pkg.image}` : null
  } else {
    packageForm.value = { name: '', code: '', type: 'bundle', total_quantity: 10, variant_count: 2, image: null, is_active: true }
    imagePreview.value = null
  }
  imageFile.value = null
  showPackageModal.value = true
}

function handleFileUpload(event) {
  const file = event.target.files[0]
  if (file) {
    imageFile.value = file
    imagePreview.value = URL.createObjectURL(file)
  }
}

async function savePackage() {
  try {
    const formData = new FormData()
    formData.append('name', packageForm.value.name)
    formData.append('code', packageForm.value.code)
    formData.append('type', packageForm.value.type)
    formData.append('total_quantity', String(packageForm.value.total_quantity))
    formData.append('is_active', packageForm.value.is_active ? '1' : '0')
    
    if (packageForm.value.variant_count) {
       formData.append('variant_count', String(packageForm.value.variant_count))
    }

    if (imageFile.value) {
      formData.append('image', imageFile.value)
    }

    if (editingPackage.value) {
      formData.append('_method', 'PUT')
      await packageApi.update(editingPackage.value.id, formData)
    } else {
      await packageApi.create(formData)
    }

    showPackageModal.value = false
    loadData()
  } catch (error) {
    alert(error.response?.data?.message || 'Gagal menyimpan')
  }
}

function openCombinationModal(pkg, combination = null) {
  selectedPackage.value = pkg
  editingCombination.value = combination
  
  if (combination) {
    // Edit mode - populate with existing data
    combinationForm.value = {
      name: combination.name,
      base_price: combination.base_price,
      items: combination.items.map(item => ({
        product_id: item.product_id,
        quantity: item.quantity
      }))
    }
    // Set combination image preview
    combinationImagePreview.value = combination.image ? `${STORAGE_BASE_URL}/${combination.image}` : null
  } else {
    // Create mode
    combinationForm.value = {
      name: '',
      base_price: '',
      items: [{ product_id: '', quantity: 5 }],
    }
    combinationImagePreview.value = null
  }
  combinationImageFile.value = null
  showCombinationModal.value = true
}

function addCombinationItem() {
  combinationForm.value.items.push({ product_id: '', quantity: 5 })
}

function removeCombinationItem(index) {
  combinationForm.value.items.splice(index, 1)
}

async function saveCombination() {
  try {
    const formData = new FormData()
    formData.append('name', combinationForm.value.name)
    formData.append('base_price', String(parseInt(combinationForm.value.base_price)))
    
    combinationForm.value.items.forEach((item, index) => {
      formData.append(`items[${index}][product_id]`, String(parseInt(item.product_id)))
      formData.append(`items[${index}][quantity]`, String(parseInt(item.quantity)))
    })

    if (combinationImageFile.value) {
      formData.append('image', combinationImageFile.value)
    }

    if (editingCombination.value) {
      formData.append('_method', 'PUT')
      await packageApi.updateCombination(editingCombination.value.id, formData)
    } else {
      await packageApi.createCombination(selectedPackage.value.id, formData)
    }
    
    showCombinationModal.value = false
    loadData()
  } catch (error) {
    alert(error.response?.data?.message || 'Gagal menyimpan')
  }
}

async function deleteCombination(combination) {
  if (!confirm(`Hapus kombinasi "${combination.name}"?`)) return

  try {
    await packageApi.deleteCombination(combination.id)
    loadData()
  } catch (error) {
    alert('Gagal menghapus')
  }
}

async function togglePackageStatus(pkg) {
  try {
    const newStatus = !pkg.is_active
    await packageApi.update(pkg.id, {
      is_active: newStatus
    })
    // Update local state directly for instant feedback
    pkg.is_active = newStatus
  } catch (error) {
    console.error('Toggle status error:', error)
    alert('Gagal mengubah status')
  }
}

async function deletePackage(pkg) {
  if (!confirm(`Hapus paket "${pkg.name}"? Semua kombinasi di dalamnya juga akan terhapus.`)) return

  try {
    await packageApi.delete(pkg.id)
    loadData()
  } catch (error) {
    alert(error.response?.data?.message || 'Gagal menghapus paket')
  }
}

function formatPrice(price) {
  return new Intl.NumberFormat('id-ID').format(price)
}

// Calculate available packs for a combination based on product stock
function getAvailablePacks(combination) {
  if (!combination.items || combination.items.length === 0) return 0
  
  let minPacks = Infinity
  
  for (const item of combination.items) {
    if (item.product && item.quantity > 0) {
      const availableFromThis = Math.floor(item.product.stock / item.quantity)
      if (availableFromThis < minPacks) {
        minPacks = availableFromThis
      }
    }
  }
  
  return minPacks === Infinity ? 0 : minPacks
}

function isLowStock(combination) {
  return getAvailablePacks(combination) <= 5
}

function openPriceSettingsModal(pkg) {
  selectedPackage.value = pkg
  
  // Initialize discounts mapping
  const discountsMap = {}
  
  // Set default 0 for all types
  customerTypes.value.forEach(type => {
    discountsMap[type.id] = 0
  })
  
  // Fill with existing discounts
  if (pkg.discounts && pkg.discounts.length > 0) {
    pkg.discounts.forEach(discount => {
      if (discountsMap.hasOwnProperty(discount.customer_type_id)) {
        discountsMap[discount.customer_type_id] = discount.discount_amount
      } else if (discount.customer_type?.id) { // Fallback if structure differs
         discountsMap[discount.customer_type.id] = discount.discount_amount
      }
    })
  }

  priceSettingsForm.value = {
    discounts: discountsMap
  }
  
  showPriceSettingsModal.value = true
}

async function savePriceSettings() {
  try {
    const discounts = Object.entries(priceSettingsForm.value.discounts).map(([typeId, amount]) => ({
      customer_type_id: parseInt(typeId),
      amount: parseInt(amount) || 0
    }))

    const data = {
      discounts: discounts
    }
    
    await packageApi.updateDiscounts(selectedPackage.value.id, data)
    showPriceSettingsModal.value = false
    loadData()
  } catch (error) {
    alert(error.response?.data?.message || 'Gagal menyimpan setting harga')
  }
}

function handleCombinationFileUpload(event) {
  const file = event.target.files[0]
  if (file) {
    combinationImageFile.value = file
    combinationImagePreview.value = URL.createObjectURL(file)
  }
}

// ── Combination-level discount override ──────────────────────────────────────

function openCombinationPriceModal(pkg, combination) {
  selectedPackage.value = pkg
  selectedCombination.value = combination

  // Init semua type ke 0
  const discountsMap = {}
  customerTypes.value.forEach(type => {
    discountsMap[type.id] = 0
  })

  // Isi dari override yang sudah ada di kombinasi ini
  if (combination.discounts && combination.discounts.length > 0) {
    combination.discounts.forEach(d => {
      const typeId = d.customer_type_id ?? d.customer_type?.id
      if (typeId && discountsMap.hasOwnProperty(typeId)) {
        discountsMap[typeId] = d.discount_amount
      }
    })
  }

  combinationPriceForm.value = { discounts: discountsMap }
  showCombinationPriceModal.value = true
}

async function saveCombinationPriceSettings() {
  try {
    const discounts = Object.entries(combinationPriceForm.value.discounts).map(([typeId, amount]) => ({
      customer_type_id: parseInt(typeId),
      amount: parseInt(amount) || 0
    }))

    await packageApi.updateCombinationDiscounts(selectedCombination.value.id, { discounts })
    showCombinationPriceModal.value = false
    loadData()
  } catch (error) {
    alert(error.response?.data?.message || 'Gagal menyimpan setting harga kombinasi')
  }
}

/**
 * Cek apakah sebuah kombinasi punya override harga (vs ikut package default)
 */
function hasOverrideDiscount(combination) {
  return combination.discounts && combination.discounts.length > 0
}
</script>

<template>
  <div class="h-full overflow-y-auto bg-slate-50/50 custom-scrollbar pb-6">
    <!-- Simple & Cool Header -->
    <div class="sticky top-0 z-20 bg-slate-50/80 backdrop-blur-md px-4 sm:px-6 pt-2.5 pb-1.5 border-b border-slate-100/50">
      <div class="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
        <div class="flex items-center gap-3">
          <div>
            <h1 class="text-base font-bold text-slate-800 leading-none">Paket & Mix</h1>
            <p class="text-[9px] font-semibold text-slate-400 uppercase tracking-wider mt-1">Manajemen Produk Paket</p>
          </div>
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <div class="relative flex-1 sm:w-64 group">
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Cari paket..."
              class="w-full pl-8 pr-4 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold placeholder:text-[10px] placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-500/5 transition-all outline-none shadow-sm"
            />
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 group-focus-within:text-primary-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          
          <button @click="openPackageModal()" class="h-9 w-9 sm:h-[38px] sm:w-auto bg-primary-500 text-white rounded-xl flex items-center justify-center gap-0 sm:gap-1.5 px-0 sm:px-4 shadow-lg shadow-primary-500/20 hover:bg-primary-600 transition-all active:scale-95 shrink-0">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="w-3 h-3"><line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/></svg>
            <span class="hidden sm:inline text-[10px] font-bold uppercase tracking-wider">Paket Baru</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Main Content -->
    <div class="px-4 sm:px-6">
      <div v-if="loading" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
        <div v-for="i in 6" :key="i" class="bg-white rounded-2xl p-4 border border-slate-100 space-y-4">
          <div class="flex items-start gap-4">
            <div class="w-16 h-16 bg-slate-50 rounded-xl shrink-0"></div>
            <div class="flex-1 space-y-2">
              <div class="h-4 bg-slate-100 rounded w-3/4"></div>
              <div class="h-3 bg-slate-50 rounded w-1/2"></div>
            </div>
          </div>
        </div>
      </div>

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 pb-20 md:pb-6">
        <div
          v-for="pkg in filteredPackages"
          :key="pkg.id"
          class="group bg-white rounded-2xl border border-slate-100 hover:shadow-lg hover:border-primary-100 transition-all duration-300 flex flex-col overflow-hidden h-full"
        >
          <!-- Package Info -->
          <div class="p-4 flex flex-col gap-3">
            <div class="flex gap-4">
              <!-- Compact Image -->
              <div class="w-16 h-16 shrink-0 bg-slate-50 rounded-xl overflow-hidden border border-slate-100 relative group-hover:scale-105 transition-transform duration-300">
                <img 
                  v-if="pkg.image" 
                  :src="`${STORAGE_BASE_URL}/${pkg.image}`" 
                  class="w-full h-full object-cover"
                  alt="Package"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-slate-200">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="w-8 h-8"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
                </div>
              </div>

              <!-- Details -->
              <div class="flex-1 min-w-0 flex flex-col">
                <div class="flex justify-between items-start mb-1">
                  <span class="text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded border border-slate-200 uppercase tracking-wider">
                    {{ pkg.code }}
                  </span>
                  <!-- Quick Actions -->
                  <div class="flex items-center gap-2">
                    <button
                      @click.stop="togglePackageStatus(pkg)"
                      :class="[
                        'relative inline-flex h-4 w-7 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ring-0',
                        pkg.is_active ? 'bg-primary-500' : 'bg-slate-200'
                      ]"
                      :title="pkg.is_active ? 'Nonaktifkan' : 'Aktifkan'"
                    >
                      <span
                        :class="[
                          'pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                          pkg.is_active ? 'translate-x-3' : 'translate-x-0'
                        ]"
                      />
                    </button>
                    <div class="flex gap-1 border-l border-slate-100 pl-2 ml-1">
                      <button 
                        @click="openPackageModal(pkg)" 
                        class="text-slate-300 hover:text-blue-600 transition-colors"
                        title="Edit Paket"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                      </button>
                      <button 
                        @click="deletePackage(pkg)" 
                        class="text-slate-300 hover:text-red-500 transition-colors"
                        title="Hapus Paket"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                      </button>
                    </div>
                  </div>
                </div>
                <h3 class="font-bold text-slate-800 text-sm leading-tight truncate mb-1">{{ pkg.name }}</h3>
                <div class="flex items-center gap-3 mt-auto">
                  <span class="text-[10px] font-medium text-slate-500 flex items-center gap-1.5">
                    <span class="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                    {{ pkg.total_quantity }} PCS
                  </span>
                  <span class="text-[10px] font-medium text-slate-500 flex items-center gap-1.5">
                     <span class="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                    {{ pkg.type === 'mix' ? `${pkg.variant_count} VARIAN` : 'BUNDLE' }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="grid grid-cols-2 gap-2">
              <button 
                @click="openCombinationModal(pkg)" 
                class="py-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all border border-slate-100 flex items-center justify-center gap-2 active:scale-95 group/btn"
              >
                <div class="w-5 h-5 rounded-full bg-white flex items-center justify-center shadow-sm group-hover/btn:scale-110 transition-transform">
                    <span class="text-xs">➕</span>
                </div>
                Mix Baru
              </button>
              <button 
                @click="openPriceSettingsModal(pkg)" 
                class="py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all border border-amber-100 flex items-center justify-center gap-2 active:scale-95 shadow-amber-900/5 group/btn"
              >
                 <div class="w-5 h-5 rounded-full bg-white flex items-center justify-center shadow-sm group-hover/btn:scale-110 transition-transform text-amber-500">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3 h-3"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                </div>
                Harga
              </button>
            </div>
          </div>

          <!-- Combinations Area -->
          <div class="flex-1 bg-slate-50/50 border-t border-slate-100 p-3 overflow-hidden flex flex-col">
            <div v-if="pkg.combinations?.length" class="space-y-2 overflow-y-auto custom-scrollbar flex-1 pr-1">
              <div
                v-for="combination in pkg.combinations"
                :key="combination.id"
                class="group/item bg-white rounded-xl p-2 flex items-center gap-3 border border-slate-100 hover:border-primary-200 transition-all relative"
                :class="isLowStock(combination) ? 'bg-red-50/30' : ''"
              >
                <!-- Combination Image -->
                <div class="w-10 h-10 shrink-0 bg-slate-50 rounded-lg overflow-hidden border border-slate-100 group-hover/item:border-primary-100 transition-colors">
                  <img v-if="combination.image" :src="`${STORAGE_BASE_URL}/${combination.image}`" class="w-full h-full object-cover" />
                  <div v-else class="w-full h-full flex items-center justify-center text-slate-300">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-5 h-5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
                  </div>
                </div>

                <!-- Info -->
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2 mb-0.5">
                    <p class="font-bold text-slate-700 text-[11px] truncate leading-none">{{ combination.name }}</p>
                    <span v-if="isLowStock(combination)" class="text-[8px] font-bold bg-red-100 text-red-600 px-1.5 py-px rounded-full animate-pulse">EMPTY</span>
                    <span v-if="hasOverrideDiscount(combination)" class="text-[8px] font-bold bg-amber-100 text-amber-600 px-1.5 py-px rounded-full">CUSTOM</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <p class="text-[10px] font-bold text-primary-600">Rp {{ formatPrice(combination.base_price) }}</p>
                    <div class="flex items-center gap-2">
                      <span class="text-[9px] font-medium text-slate-400 capitalize">{{ getAvailablePacks(combination) }} packs</span>
                      
                      <!-- Item Actions (Hover Only) -->
                      <div class="flex opacity-0 group-hover/item:opacity-100 transition-opacity gap-1">
                         <button @click="openCombinationPriceModal(pkg, combination)" 
                           :class="['p-0.5 rounded transition-colors', hasOverrideDiscount(combination) ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-400 hover:bg-slate-50']"
                           :title="hasOverrideDiscount(combination) ? 'Edit Harga Override' : 'Set Harga Override'"
                         >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3 h-3"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                         </button>
                         <button @click="openCombinationModal(pkg, combination)" class="text-blue-500 hover:bg-blue-50 p-0.5 rounded">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3 h-3"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                         </button>
                         <button @click="deleteCombination(combination)" class="text-red-500 hover:bg-red-50 p-0.5 rounded">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3 h-3"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                         </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <div v-else class="flex-1 flex flex-col items-center justify-center text-slate-300 border-2 border-dashed border-slate-100 rounded-xl bg-slate-50/30 min-h-[100px]">
              <span class="text-xl opacity-30 mb-2">🔍</span>
              <p class="text-[9px] font-bold uppercase tracking-widest text-slate-400">Belum ada mix</p>
            </div>
          </div>
        </div>
      </div>
    </div>


    <!-- Package Modal -->
    <Teleport to="body">
    <div v-if="showPackageModal" @click.self="showPackageModal = false" class="ios-sheet-backdrop fixed inset-0 bg-slate-900/60 flex items-end sm:items-center justify-center z-[9999] p-0 sm:p-4 backdrop-blur-sm">
 <div class="max-h-[92dvh] ios-sheet-panel rounded-t-3xl sm:rounded-3xl bg-white w-full md:max-w-sm shadow-2xl overflow-hidden flex flex-col ">
          <!-- iOS Grab Handle -->
          <div class="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
            <span class="w-10 h-1 rounded-full bg-slate-300/80"></span>
          </div>
        <!-- Header -->
        <div class="px-5 py-3.5 flex justify-between items-center border-b border-slate-100/70 shrink-0">
          <div class="w-8"></div>
          <h2 class="text-base font-semibold text-slate-800 tracking-tight text-center">
            {{ editingPackage ? 'Edit Paket' : 'Paket Baru' }}
          </h2>
          <button type="button" @click="showPackageModal = false" class="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-all active:scale-90" aria-label="Tutup">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Form Content -->
        <div class="flex-1 p-5 space-y-4 overflow-y-auto">
          <div class="space-y-1.5">
            <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-1">Nama Paket</label>
            <input v-model="packageForm.name" type="text" class="w-full bg-slate-50 border-2 border-slate-50 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 focus:bg-white focus:border-primary-500/20 transition-all outline-none" placeholder="Contoh: Paket Family..." required />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-1">Kode</label>
              <input v-model="packageForm.code" type="text" class="w-full bg-slate-50 border-2 border-slate-50 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 focus:bg-white focus:border-primary-500/20 transition-all outline-none uppercase" placeholder="PKT-001" required />
            </div>
            <div class="space-y-1.5">
              <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-1">Tipe</label>
              <div class="relative">
                <select v-model="packageForm.type" class="w-full bg-slate-50 border-2 border-slate-50 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 focus:bg-white focus:border-primary-500/20 transition-all outline-none appearance-none cursor-pointer">
                  <option value="bundle">Bundle</option>
                  <option value="mix">Mix Varian</option>
                </select>
                <svg class="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"/></svg>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-1">Total Qty</label>
              <input v-model="packageForm.total_quantity" type="number" class="w-full bg-slate-50 border-2 border-slate-50 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 focus:bg-white focus:border-primary-500/20 transition-all outline-none" required />
            </div>
            <div class="space-y-1.5" v-if="packageForm.type === 'mix'">
              <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-1">Varian</label>
              <input v-model="packageForm.variant_count" type="number" class="w-full bg-slate-50 border-2 border-slate-50 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 focus:bg-white focus:border-primary-500/20 transition-all outline-none" />
            </div>
          </div>
          <div class="flex items-center justify-between p-3 bg-slate-50/50 rounded-xl border border-slate-100 mb-2">
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-sm shadow-sm ring-1 ring-slate-200/50">
                
              </div>
              <div>
                <p class="text-[11px] font-bold text-slate-700 leading-none">Status Paket</p>
                <p class="text-[9px] text-slate-400 font-medium mt-1">{{ packageForm.is_active ? 'Paket Aktif & Muncul' : 'Paket Nonaktif / Sembunyi' }}</p>
              </div>
            </div>
            <label class="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" v-model="packageForm.is_active" class="sr-only peer">
              <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none ring-4 ring-primary-500/0 peer-focus:ring-primary-500/10 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-500"></div>
            </label>
          </div>

          <label class="flex items-center gap-3.5 p-3 bg-slate-50/70 hover:bg-slate-100/70 rounded-2xl border border-dashed border-slate-200 cursor-pointer transition-all active:scale-[0.98]">
            <input type="file" @change="handleFileUpload" accept="image/*" class="hidden" />
            <div class="w-14 h-14 rounded-xl overflow-hidden bg-white shadow-sm flex-shrink-0 border border-slate-100 flex items-center justify-center text-slate-400">
              <img v-if="imagePreview" :src="imagePreview" class="w-full h-full object-cover" />
              <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="w-6 h-6"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
            </div>
            <div class="flex-1 min-w-0">
              <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-orange-50 text-[#A73400] text-[11px] font-semibold">
                {{ imagePreview ? 'Ganti Gambar Paket' : 'Upload Gambar Paket' }}
              </span>
              <p class="text-[11px] text-slate-400 mt-1 font-medium truncate">Ketuk untuk pilih foto</p>
            </div>
          </label>
        </div>

        <!-- Action Footer -->
        <div class="p-4 bg-white border-t border-slate-100/70 shrink-0">
          <form @submit.prevent="savePackage" class="w-full">
            <button 
              type="submit" 
              class="w-full py-3 px-4 rounded-full bg-primary-500 text-white font-semibold text-sm shadow-lg shadow-primary-500/25 hover:bg-primary-600 transition-all flex items-center justify-center gap-2"
            >
              <span>{{ editingPackage ? 'Update' : 'Simpan' }}</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" class="w-3 h-3"><path d="M5 13l4 4L19 7"/></svg>
            </button>
          </form>
        </div>
      </div>
    </div>
    </Teleport>

    <!-- Combination Modal (Mix/Kombinasi) -->
    <Teleport to="body">
    <div v-if="showCombinationModal" @click.self="showCombinationModal = false" class="ios-sheet-backdrop fixed inset-0 bg-slate-900/60 flex items-end sm:items-center justify-center z-[9999] p-0 sm:p-4 backdrop-blur-sm">
 <div class="ios-sheet-panel rounded-t-3xl sm:rounded-3xl bg-white w-full max-h-[92dvh] md:max-w-sm md:max-h-[90vh] shadow-2xl overflow-hidden flex flex-col ">
          <!-- iOS Grab Handle -->
          <div class="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
            <span class="w-10 h-1 rounded-full bg-slate-300/80"></span>
          </div>
        <!-- Header -->
        <div class="px-5 py-3.5 flex justify-between items-center border-b border-slate-100/70 shrink-0">
          <div class="w-8"></div>
          <h2 class="text-base font-semibold text-slate-800 tracking-tight text-center">
            {{ editingCombination ? 'Edit Mix' : 'Mix Baru' }}
          </h2>
          <button type="button" @click="showCombinationModal = false" class="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-all active:scale-90" aria-label="Tutup">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Form Content -->
        <div class="flex-1 overflow-hidden flex flex-col p-5 space-y-4">
          <div class="space-y-4 overflow-y-auto px-1 custom-scrollbar pb-2">
            <!-- Name & Price -->
            <div class="grid grid-cols-5 gap-3">
              <div class="col-span-3 space-y-1.5">
                <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-1">Nama Mix</label>
                <input v-model="combinationForm.name" type="text" class="w-full bg-slate-50 border-2 border-slate-50 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 focus:bg-white focus:border-primary-500/20 transition-all outline-none" placeholder="Ayam +..." required />
              </div>
              <div class="col-span-2 space-y-1.5">
                <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-1">Harga</label>
                <input v-model="combinationForm.base_price" type="number" class="w-full bg-slate-50 border-2 border-slate-50 rounded-xl px-4 py-2 text-sm font-medium text-primary-600 focus:bg-white focus:border-primary-500/20 transition-all outline-none" required />
              </div>
            </div>

            <!-- Compact Photo Upload -->
            <label class="flex items-center gap-3 p-3 bg-slate-50/70 hover:bg-slate-100/70 rounded-2xl border border-dashed border-slate-200 cursor-pointer transition-all active:scale-[0.98]">
              <input type="file" @change="handleCombinationFileUpload" accept="image/*" class="hidden" />
              <div class="w-11 h-11 rounded-xl overflow-hidden bg-white shadow-sm flex-shrink-0 border border-slate-100 flex items-center justify-center text-slate-400">
                <img v-if="combinationImagePreview" :src="combinationImagePreview" class="w-full h-full object-cover" />
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="w-5 h-5"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              </div>
              <div class="flex-1 min-w-0">
                <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-orange-50 text-[#A73400] text-[11px] font-semibold">
                  {{ combinationImagePreview ? 'Ganti Foto Kombinasi' : 'Upload Foto Kombinasi' }}
                </span>
                <p class="text-[10px] text-slate-400 mt-1 font-medium truncate">Ketuk untuk pilih foto</p>
              </div>
            </label>

            <!-- Products List -->
            <div class="space-y-3">
              <div class="flex justify-between items-center ml-1">
                <label class="text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em]">Item Mix</label>
                <button type="button" @click="addCombinationItem" class="text-[10px] font-medium text-primary-600 uppercase tracking-tighter hover:text-primary-700">+ Tambah</button>
              </div>
              <div class="space-y-2">
                <div
                  v-for="(item, index) in combinationForm.items"
                  :key="index"
                  class="flex gap-2 p-1.5 bg-slate-50/50 rounded-xl border border-slate-100 hover:border-slate-200 transition-all"
                >
                  <div class="flex-1 relative">
                    <select v-model="item.product_id" class="w-full bg-white border border-slate-100 rounded-lg px-2 py-1.5 text-[10px] font-medium text-slate-700 appearance-none focus:border-primary-500/30 outline-none" required>
                      <option value="">Pilih...</option>
                      <option v-for="product in products" :key="product.id" :value="product.id">
                        {{ product.name }}
                      </option>
                    </select>
                  </div>
                  <div class="w-12">
                    <input
                      v-model="item.quantity"
                      type="number"
                      class="w-full bg-white border border-slate-100 rounded-lg px-1 py-1.5 text-[10px] text-center font-medium text-slate-700 focus:border-primary-500/30 outline-none"
                      required
                    />
                  </div>
                  <button
                    v-if="combinationForm.items.length > 1"
                    type="button"
                    @click="removeCombinationItem(index)"
                    class="w-7 h-7 flex items-center justify-center rounded-lg bg-white text-slate-300 hover:text-red-500 shadow-sm"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" class="w-3 h-3"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Action Footer -->
        <div class="p-4 bg-white border-t border-slate-100/70 shrink-0">
          <form @submit.prevent="saveCombination" class="w-full">
            <button 
              type="submit" 
              class="w-full py-3 px-4 rounded-full bg-primary-500 text-white font-semibold text-sm shadow-lg shadow-primary-500/25 hover:bg-primary-600 transition-all flex items-center justify-center gap-2"
            >
              <span>{{ editingCombination ? 'Update' : 'Simpan' }}</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" class="w-3 h-3"><path d="M5 13l4 4L19 7"/></svg>
            </button>
          </form>
        </div>
      </div>
    </div>
    </Teleport>

    <!-- Price Settings Modal -->
    <Teleport to="body">
    <div v-if="showPriceSettingsModal" @click.self="showPriceSettingsModal = false" class="ios-sheet-backdrop fixed inset-0 bg-slate-900/60 flex items-end sm:items-center justify-center z-[9999] md:p-0 sm:p-4 backdrop-blur-sm">
 <div class="ios-sheet-panel rounded-t-3xl sm:rounded-3xl bg-white md:rounded-[2.5rem] w-full h-auto max-h-[92dvh] md:h-auto md:max-w-sm shadow-2xl overflow-hidden flex flex-col ">
          <!-- iOS Grab Handle -->
          <div class="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
            <span class="w-10 h-1 rounded-full bg-slate-300/80"></span>
          </div>
        <!-- Header -->
        <div class="px-6 pt-8 md:pt-6 pb-2 flex justify-between items-center bg-slate-50/50 border-b border-slate-100/50">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 bg-white rounded-xl shadow-sm flex items-center justify-center text-sm">💰</div>
            <h2 class="text-lg font-medium text-slate-800 tracking-tight">
               Setting Harga
            </h2>
          </div>
          <button @click="showPriceSettingsModal = false" class="w-8 h-8 flex items-center justify-center rounded-xl bg-white text-slate-400 hover:text-red-500 shadow-sm transition-all active:scale-90">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Form Content -->
        <div class="flex-1 p-6 space-y-4 overflow-y-auto">
          <div class="bg-primary-50 p-4 rounded-2xl text-[10px] text-primary-700 font-bold leading-relaxed border border-primary-100 flex gap-3">
            <div class="w-5 h-5 bg-white rounded-lg flex items-center justify-center shrink-0 shadow-sm">💡</div>
            <span>Atur potongan harga (Rp) untuk tiap tipe customer. Harga jual akan berkurang otomatis sesuai nilai ini.</span>
          </div>

          <div class="grid grid-cols-2 gap-3 max-h-[40vh] overflow-y-auto px-1 custom-scrollbar pb-2">
            <div v-for="type in customerTypes" :key="type.id" class="space-y-1.5 p-3 bg-slate-50 rounded-2xl border border-slate-50 hover:bg-white hover:border-slate-100 transition-all">
              <label class="text-[9px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-0.5 truncate block">{{ type.name }}</label>
              <div class="relative group">
                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-medium text-slate-400 group-focus-within:text-primary-500 transition-colors">Rp</span>
                <input 
                  v-model="priceSettingsForm.discounts[type.id]" 
                  type="number" 
                  class="w-full bg-white border border-slate-100 rounded-xl pl-8 pr-3 py-2 text-xs font-medium text-slate-700 focus:border-primary-500/30 focus:ring-4 focus:ring-primary-500/5 transition-all outline-none" 
                  placeholder="0" 
                  min="0" 
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Action Footer -->
        <div class="p-4 bg-white border-t border-slate-100/70 shrink-0">
          <form @submit.prevent="savePriceSettings" class="w-full">
            <button 
              type="submit" 
              class="w-full py-3 px-4 rounded-full bg-primary-500 text-white font-semibold text-sm shadow-lg shadow-primary-500/25 hover:bg-primary-600 transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <span>Simpan</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" class="w-3.5 h-3.5"><path d="M5 13l4 4L19 7"/></svg>
            </button>
          </form>
        </div>
      </div>
    </div>
    </Teleport>

    <!-- Combination Price Override Modal -->
    <Teleport to="body">
    <div v-if="showCombinationPriceModal" @click.self="showCombinationPriceModal = false" class="ios-sheet-backdrop fixed inset-0 bg-slate-900/60 flex items-end sm:items-center justify-center z-[9999] md:p-0 sm:p-4 backdrop-blur-sm">
 <div class="ios-sheet-panel rounded-t-3xl sm:rounded-3xl bg-white md:rounded-[2.5rem] w-full h-auto max-h-[92dvh] md:h-auto md:max-w-sm shadow-2xl overflow-hidden flex flex-col ">
          <!-- iOS Grab Handle -->
          <div class="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
            <span class="w-10 h-1 rounded-full bg-slate-300/80"></span>
          </div>
        <!-- Header -->
        <div class="px-6 pt-8 md:pt-6 pb-2 flex justify-between items-center bg-slate-50/50 border-b border-slate-100/50">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 bg-white rounded-xl shadow-sm flex items-center justify-center text-sm">🎯</div>
            <div>
              <h2 class="text-base font-semibold text-slate-800 tracking-tight leading-none">Harga Override</h2>
              <p class="text-[10px] text-slate-400 font-medium mt-0.5 truncate max-w-[180px]">{{ selectedCombination?.name }}</p>
            </div>
          </div>
          <button @click="showCombinationPriceModal = false" class="w-8 h-8 flex items-center justify-center rounded-xl bg-white text-slate-400 hover:text-red-500 shadow-sm transition-all active:scale-90">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Form Content -->
        <div class="flex-1 p-6 space-y-4 overflow-y-auto">
          <!-- Info box -->
          <div class="bg-amber-50 p-4 rounded-2xl text-[10px] text-amber-700 font-bold leading-relaxed border border-amber-100 flex gap-3">
            <div class="w-5 h-5 bg-white rounded-lg flex items-center justify-center shrink-0 shadow-sm">🎯</div>
            <span>Override potongan harga khusus untuk menu <strong>{{ selectedCombination?.name }}</strong> ini saja. 
            Isi 0 untuk ikuti setting harga paket (default). Hanya nilai &gt; 0 yang disimpan sebagai override.</span>
          </div>

          <!-- Package default reference -->
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-100">
            <p class="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-2">Default Paket ({{ selectedPackage?.name }})</p>
            <div class="flex flex-wrap gap-2">
              <div v-for="type in customerTypes" :key="type.id" class="flex items-center gap-1.5">
                <span class="text-[9px] font-medium text-slate-500">{{ type.name }}:</span>
                <span class="text-[9px] font-bold text-slate-700">
                  Rp {{ formatPrice(selectedPackage?.discounts?.find(d => d.customer_type_id === type.id)?.discount_amount ?? 0) }}
                </span>
              </div>
            </div>
          </div>

          <!-- Override inputs -->
          <div class="grid grid-cols-2 gap-3 max-h-[40vh] overflow-y-auto px-1 custom-scrollbar pb-2">
            <div v-for="type in customerTypes" :key="type.id" class="space-y-1.5 p-3 bg-slate-50 rounded-2xl border border-slate-50 hover:bg-white hover:border-amber-100 transition-all">
              <label class="text-[9px] font-medium text-slate-400 uppercase tracking-[0.2em] ml-0.5 truncate block">{{ type.name }}</label>
              <div class="relative group">
                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-medium text-slate-400 group-focus-within:text-amber-500 transition-colors">Rp</span>
                <input 
                  v-model="combinationPriceForm.discounts[type.id]" 
                  type="number" 
                  class="w-full bg-white border border-slate-100 rounded-xl pl-8 pr-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-400/50 focus:ring-4 focus:ring-amber-400/10 transition-all outline-none" 
                  placeholder="0 = paket default" 
                  min="0" 
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Action Footer -->
        <div class="p-4 bg-white border-t border-slate-100/70 shrink-0">
          <form @submit.prevent="saveCombinationPriceSettings" class="w-full">
            <button 
              type="submit" 
              class="w-full py-3 px-4 rounded-full bg-primary-500 text-white font-semibold text-sm shadow-lg shadow-primary-500/25 hover:bg-primary-600 transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <span>Simpan Override</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" class="w-3.5 h-3.5"><path d="M5 13l4 4L19 7"/></svg>
            </button>
          </form>
        </div>
      </div>
    </div>
    </Teleport>
  </div>
</template>
