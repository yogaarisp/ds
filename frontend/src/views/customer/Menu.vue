<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import api, { STORAGE_BASE_URL } from '@/api'
import LazyImage from '@/components/LazyImage.vue'
import CombinationDetailModal from '@/components/CombinationDetailModal.vue'
import CartPreviewModal from '@/components/CartPreviewModal.vue'
import DsFloatingCartBar from '@/components/customer/DsFloatingCartBar.vue'
import { useCartStore } from '@/stores/cart'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const route = useRoute()
const cartStore = useCartStore()
const authStore = useAuthStore()

const categories = [
  { id: 'mix1', name: 'Mix 1 Varian', type: 'package', query: 'Mix 1' },
  { id: 'mix2', name: 'Mix 2 Varian', type: 'package', query: 'Mix 2' },
  { id: 'mix3', name: 'Mix 3 Varian', type: 'package', query: 'Mix 3' },
  { id: 'mix5', name: 'Mix 5 Varian', type: 'package', query: 'Mix 5' },
  { id: 'ciraso', name: 'Ciraso', type: 'package', query: 'Ciraso' },
  { id: 'paket5', name: 'Paket 5 Pcs', type: 'package', query: 'Paket 5' },
  { id: 'satuan', name: 'Paket Satuan', type: 'products', query: '' },
]

const activeCategory = ref(categories[0])
const packages = ref([])
const products = ref([])
const loading = ref(false)
const user = ref(null)

// Modal State
const showDetailModal = ref(false)
const showCartPreview = ref(false)
const selectedCombination = ref(null)

// Product Bottom Sheet State (Paket Satuan)
const showProductSheet = ref(false)
const selectedProduct = ref(null)
const productQty = ref(1)

function openProductSheet(product) {
  if (!product || product.stock <= 0) return
  selectedProduct.value = product
  productQty.value = 1
  showProductSheet.value = true
}

function closeProductSheet() {
  showProductSheet.value = false
  setTimeout(() => {
    if (!showProductSheet.value) selectedProduct.value = null
  }, 260)
}

function confirmProductToCart() {
  if (!selectedProduct.value || selectedProduct.value.stock <= 0) return
  const p = selectedProduct.value
  const price = p.final_price ?? p.base_price
  cartStore.addItem({
    type: 'product',
    id: p.id,
    name: p.name,
    price: price,
    image: p.image,
    quantity: productQty.value
  })
  closeProductSheet()
}

let revealObserver = null
if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed')
          revealObserver.unobserve(entry.target)
        }
      })
    },
    { threshold: 0.06, rootMargin: '0px 0px -20px 0px' }
  )
}

const vReveal = {
  mounted(el, binding) {
    const delay = Number(binding.value) || 0
    el.style.transitionDelay = `${delay}ms`
    el.classList.add('scroll-reveal-item')
    if (!revealObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.classList.add('is-revealed')
      return
    }
    revealObserver.observe(el)
  },
  unmounted(el) {
    if (revealObserver) revealObserver.unobserve(el)
  }
}

const isMounted = ref(false)

onMounted(async () => {
  isMounted.value = true
  
  // Get user from store or local storage
  if (authStore.user) {
    user.value = authStore.user
  } else {
    const userData = localStorage.getItem('user')
    if (userData) {
      user.value = JSON.parse(userData)
    }
  }

  await fetchData()
  if (isMounted.value) {
    window.addEventListener('scroll', handleScroll)
  }
})

onUnmounted(() => {
  isMounted.value = false
  window.removeEventListener('scroll', handleScroll)
  if (revealObserver) revealObserver.disconnect()
})

async function fetchData() {
  loading.value = true
  try {
    const params = { 
      active: true,
      ...(user.value ? { customer_id: user.value.id } : {})
    }
    const [pkgRes, prodRes] = await Promise.all([
      api.get('/packages', { params }),
      api.get('/products', { params })
    ])
    if (isMounted.value) {
      packages.value = pkgRes.data
      products.value = prodRes.data
    }
  } catch (error) {
    console.error('Failed to fetch data:', error)
  } finally {
    if (isMounted.value) {
      loading.value = false
    }
  }
}

const allCategoriesContent = computed(() => {
  return categories.map(cat => {
    if (cat.type === 'package') {
       const pkg = packages.value.find(p => p.name && p.name.toLowerCase().includes(cat.query.toLowerCase()))
       if (pkg) {
          const combinations = (pkg.combinations || []).map(combo => ({
            ...combo,
            _unique_key: `combo-${pkg.id}-${combo.id}`,
            original_name: combo.name,
            final_price: combo.final_price || combo.base_price,
            package_id: pkg.id // Needed for context
          }))
          return { ...cat, viewType: 'combinations', items: combinations, packageData: pkg }
       }
       return { ...cat, viewType: 'combinations', items: [] }
    } 
    
    // products or search
    let items = []
    if (cat.type === 'products') {
       items = products.value.map(p => ({ ...p, _unique_key: `prod-${cat.id}-${p.id}` }))
    } else if (cat.type === 'search') {
       const pkgs = packages.value.filter(p => p.name && p.name.toLowerCase().includes(cat.query.toLowerCase()))
       const prods = products.value.filter(p => p.name && p.name.toLowerCase().includes(cat.query.toLowerCase()))
       items = [
          ...pkgs.map(p => ({ ...p, _unique_key: `search-pkg-${p.id}` })), 
          ...prods.map(p => ({ ...p, _unique_key: `search-prod-${p.id}` }))
       ]
    }
    
    return { ...cat, viewType: 'list', items }
  })
})

function scrollToCategory(cat) {
  activeCategory.value = cat
  const el = document.getElementById(`category-${cat.id}`)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' })
  }
}

// Scroll Spy
function handleScroll() {
  const offset = 150 // Increased offset for better trigger point
  
  // Find visible section
  for (const cat of categories) {
    const el = document.getElementById(`category-${cat.id}`)
    if (el) {
       const rect = el.getBoundingClientRect()
       
       // Check if element is in viewport (with offset)
       // rect.top <= offset means the top of the element is above the offset line
       // rect.bottom > offset means the bottom of the element is below the offset line
       if (rect.top <= offset && rect.bottom > offset) {
          if (activeCategory.value.id !== cat.id) {
            activeCategory.value = cat
            // Manual scroll for sidebar to avoid window jumping
            const sidebarContainer = document.getElementById('sidebar-container')
            const sidebarBtn = document.getElementById(`sidebar-btn-${cat.id}`)
            
            if (sidebarContainer && sidebarBtn) {
                const btnRect = sidebarBtn.getBoundingClientRect()
                const containerRect = sidebarContainer.getBoundingClientRect()
                
                // Calculate target scroll to center the button
                const relativeTop = btnRect.top - containerRect.top
                const targetScroll = sidebarContainer.scrollTop + relativeTop - (containerRect.height / 2) + (btnRect.height / 2)
                
                sidebarContainer.scrollTo({
                    top: targetScroll,
                    behavior: 'smooth'
                })
            }
          }
          break
       }
    }
  }
}

// Mix Logic Helpers
function openDetail(combination, pkg) {
  selectedCombination.value = combination
  // We need to ensure we have the package ID.
  // combination.package_id was added in computed
  showDetailModal.value = true
}

function handleAddToCartFromModal(item) {
   // Find the package context from selectedCombination or similar
   // We stored package_id in the item/combination
   // But wait, handleAddToCartFromModal receives 'item' which is the emitted object from modal.
   // The modal emits { ...combination, quantity, ... }
   
   // We need to find the package ID. 
   // In the new logic, 'selectedCombination' has 'package_id'.
   
   console.log('🛒 Add to cart from modal - Auth & Table check:', {
     isAuthenticated: authStore.isAuthenticated,
     hasTable: cartStore.hasTable,
     tableCode: cartStore.tableCode,
     tableName: cartStore.tableName
   })
   
   // REMOVED AUTH CHECK - Let user add to cart first, check auth at checkout
   // This is more user-friendly for QR scan flow
   
   console.log('✅ Adding package to cart from modal')
   cartStore.addItem({
      type: 'package',
      id: selectedCombination.value.package_id, // Use stored package_id
      package_combination_id: item.id,
      name: item.name, 
      price: item.price,
      image: item.image,
      quantity: item.quantity,
      is_frozen: item.is_frozen
   })
   showDetailModal.value = false
   selectedCombination.value = null
}

function addToCart(item, type = 'product') {
  console.log('🛒 Add to cart - Auth & Table check:', {
    isAuthenticated: authStore.isAuthenticated,
    hasTable: cartStore.hasTable,
    tableCode: cartStore.tableCode,
    tableName: cartStore.tableName
  })
  
  // REMOVED AUTH CHECK - Let user add to cart first, check auth at checkout
  // This is more user-friendly for QR scan flow

  console.log('✅ Adding product to cart')
  if (type === 'product') {
    const price = item.final_price ?? item.base_price
    cartStore.addItem({
      type: 'product',
      id: item.id,
      name: item.name,
      price: price,
      image: item.image,
      quantity: 1
    })
    // alert('Produk ditambahkan ke keranjang')
  }
}

function formatCurrency(value) {
  const val = Number(value) || 0
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(val)
}

function goToCheckout() {
  console.log('🛒 Go to checkout - Auth & Table check:', {
    isAuthenticated: authStore.isAuthenticated,
    hasTable: cartStore.hasTable,
    tableCode: cartStore.tableCode,
    tableName: cartStore.tableName,
    cartItems: cartStore.cart.length
  })
  
  // REMOVED AUTH CHECK - Let user go to cart, check auth there
  // Cart page will handle auth prompt if needed
  
  console.log('✅ Navigating to cart')
  showCartPreview.value = false
  router.push('/customer/cart')
}
</script>

<template>
  <div class="min-h-screen bg-slate-50 dark:bg-slate-900">
    <!-- Sidebar -->
    <div id="sidebar-container" class="fixed left-0 top-0 bottom-0 w-[72px] sm:w-[80px] overflow-y-auto bg-slate-50 dark:bg-slate-900 z-30 pb-24 scrollbar-hide border-r border-slate-100 dark:border-slate-800">
      <div class="flex flex-col gap-2 py-2">
        <button
          v-for="cat in categories"
          :key="cat.id"
          :id="`sidebar-btn-${cat.id}`"
          @click="scrollToCategory(cat)"
          class="flex flex-col items-center justify-center py-2 px-1 transition-all relative rounded-r-xl mx-0"
          :class="activeCategory.id === cat.id ? 'bg-white dark:bg-slate-800 text-primary-600 font-bold shadow-sm z-10' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'"
        >
          <!-- Active Indicator (Hidden or stylized differently) -->
          <div v-if="activeCategory.id === cat.id" class="absolute left-0 top-1/2 -translate-y-1/2 h-8 w-1 bg-primary-500 rounded-r-full"></div>
          
          <span class="font-label text-label-sm text-center leading-tight line-clamp-2 w-full px-1 py-2" :class="activeCategory.id === cat.id ? 'text-primary-700' : 'text-slate-500 dark:text-slate-400'">{{ cat.name }}</span>
        </button>
      </div>
    </div>

    <!-- Content Area -->
    <div class="bg-white dark:bg-slate-900 relative scroll-smooth ml-[72px] sm:ml-[80px] min-h-screen" id="menu-content">
      <!-- Loading State (iOS Logo Loader) -->
      <div v-if="loading" class="flex flex-col items-center justify-center min-h-[75vh] px-6">
        <div class="w-16 h-16 rounded-2xl bg-white dark:bg-slate-800 p-2 shadow-[0_14px_32px_-10px_rgba(167,52,0,0.28)] border border-orange-100/80 dark:border-slate-700 flex items-center justify-center menu-logo-pulse">
          <img src="/pwa-192x192.png" alt="Dimsum Sarang" class="w-full h-full object-contain rounded-xl" />
        </div>
        <div class="mt-4 w-24 h-1 rounded-full bg-orange-100 dark:bg-slate-800 overflow-hidden">
          <div class="h-full w-1/2 rounded-full bg-gradient-to-r from-[#A73400] to-[#D9531E] menu-bar-glide"></div>
        </div>
        <p class="mt-2.5 text-xs font-medium text-slate-400 dark:text-slate-500 tracking-wide">Memuat menu...</p>
      </div>

      <div v-else class="pb-24">
        
        <div 
           v-for="section in allCategoriesContent" 
           :key="section.id"
           :id="`category-${section.id}`"
           class="scroll-mt-4"
        >
            <!-- Header -->
            <h2 class="font-title text-title-md text-slate-800 dark:text-slate-100 mb-2 px-3 pt-3 sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm z-20 py-3 shadow-sm">
              {{ section.name }}
              <!-- Table Badge -->
              <span v-if="cartStore.hasTable && section.id === allCategoriesContent[0]?.id" class="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm uppercase bg-emerald-100 text-emerald-700">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M3 10V7h18v3m-3 0v11M6 10v11m-3-11h18" />
                </svg>
                {{ cartStore.tableName }}
              </span>
            </h2>

            <!-- MIX / PACKAGE VIEW -->
            <div v-if="section.viewType === 'combinations'" class="space-y-6">
              
              <!-- Variants List -->
              <div class="space-y-0">
                <div 
                  v-for="combo in section.items" 
                  :key="combo._unique_key || combo.id" 
                  @click="openDetail(combo, section.packageData)"
                  class="flex gap-3 py-2 px-2 rounded-xl border border-transparent bg-white dark:bg-slate-800 transition-all cursor-pointer active:scale-[0.98]"
                >
                   <!-- Image -->
                   <div class="w-20 h-20 shrink-0 bg-slate-50 dark:bg-slate-700 rounded-lg overflow-hidden border border-transparent">
                      <LazyImage 
                        v-if="combo.image" 
                        :src="`${STORAGE_BASE_URL}/${combo.image}`" 
                        class="w-full h-full object-cover"
                      />
                      <div v-else class="w-full h-full flex items-center justify-center text-2xl">📦</div>
                      <!-- Sold Out Overlay -->
                      <div v-if="combo.stock <= 0" class="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex items-center justify-center z-10">
                        <span class="font-label text-label-sm text-slate-400 border border-slate-300 px-2 py-1 rounded-md rotate-[-12deg] tracking-widest uppercase bg-white/80 shadow-sm text-center">SOLD OUT</span>
                      </div>
                   </div>

                   <!-- Details -->
                   <div class="flex-1 min-w-0 flex flex-col justify-between">
                     <div>
                       <h3 class="font-title text-title-sm text-slate-800 dark:text-slate-100 mb-1">{{ combo.name }}</h3>
                       <div class="font-body text-body-sm text-slate-500 dark:text-slate-400 line-clamp-2">
                         <span v-for="(item, idx) in combo.items" :key="idx">
                           {{ item.product?.name }} ({{ item.quantity }}){{ idx < combo.items.length - 1 ? ', ' : '' }}
                         </span>
                       </div>
                     </div>
                     
                     <div class="flex items-end justify-between mt-2">
                       <div class="font-label text-label-lg text-primary-600 tabular-nums">{{ formatCurrency(combo.final_price) }}</div>
                       
                       <!-- Add Button -->
                       <button 
                          @click.stop="combo.stock > 0 ? openDetail(combo, section.packageData) : null"
                          class="h-8 w-8 flex items-center justify-center bg-primary-50 text-primary-600 font-title text-title-md rounded-lg border border-primary-100 active:scale-95 disabled:opacity-50 disabled:grayscale disabled:pointer-events-none"
                          :disabled="combo.stock <= 0"
                        >
                          +
                        </button>
                     </div>
                   </div>
                </div>
                
                <div v-if="!section.items.length" class="text-center py-10 text-slate-400 dark:text-slate-500">
                   <div class="text-4xl mb-2">🤔</div>
                   <p>Belum ada varian tersedia</p>
                </div>
              </div>
            </div>

            <!-- PRODUCTS VIEW (Paket Satuan) -->
            <div v-else-if="section.viewType === 'list'" class="grid grid-cols-1 gap-0">
               <div v-for="(product, pIdx) in section.items" :key="product._unique_key || product.id" v-reveal="Math.min(pIdx * 35, 175)" @click="product.stock > 0 ? openProductSheet(product) : null" class="flex gap-3 py-2 px-2 rounded-xl border border-transparent bg-white dark:bg-slate-800 transition-all cursor-pointer active:scale-[0.98]">
                   <!-- Image -->
                   <div class="w-20 h-20 shrink-0 bg-slate-50 dark:bg-slate-700 rounded-lg overflow-hidden border border-transparent relative">
                      <LazyImage 
                        v-if="product.image" 
                        :src="`${STORAGE_BASE_URL}/${product.image}`" 
                        class="w-full h-full object-cover"
                      />
                      <div v-else class="w-full h-full flex items-center justify-center text-2xl">🥟</div>
                      <!-- Sold Out Overlay -->
                      <div v-if="product.stock <= 0" class="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex items-center justify-center z-10">
                        <span class="font-label text-label-sm text-slate-400 border border-slate-300 px-2 py-1 rounded-md rotate-[-12deg] tracking-widest uppercase bg-white/80 shadow-sm text-center">SOLD OUT</span>
                      </div>
                   </div>

                   <!-- Details -->
                   <div class="flex-1 min-w-0 flex flex-col justify-between">
                     <div>
                       <h3 class="font-title text-title-sm text-slate-800 dark:text-slate-100 mb-1">{{ product.name }}</h3>
                       <p class="font-body text-body-sm text-slate-500 dark:text-slate-400 line-clamp-2">{{ product.description || 'Enak dan bergizi' }}</p>
                     </div>
                     
                     <div class="flex items-end justify-between mt-2">
                       <div class="font-label text-label-lg text-primary-600 tabular-nums">{{ formatCurrency(product.final_price ?? product.base_price) }}</div>
                       <button 
                          @click.stop="product.stock > 0 ? openProductSheet(product) : null"
                          class="h-8 w-8 flex items-center justify-center bg-primary-50 text-primary-600 font-title text-title-md rounded-lg border border-primary-100 active:scale-95 disabled:opacity-50 disabled:grayscale disabled:pointer-events-none"
                          :disabled="product.stock <= 0"
                        >
                          +
                        </button>
                     </div>
                   </div>
               </div>
               
               <div v-if="!section.items.length" class="text-center py-10 text-slate-400 dark:text-slate-500">
                 <p>Tidak ada produk ditemukan</p>
               </div>
            </div>

        </div>

      </div>
    </div>

    <!-- Detail Modal (Mix / Paket) -->
    <CombinationDetailModal
      :show="showDetailModal"
      :combination="selectedCombination || {}"
      @close="showDetailModal = false; setTimeout(() => { if (!showDetailModal) selectedCombination = null }, 260)"
      @add-to-cart="handleAddToCartFromModal"
    />

    <!-- Product Bottom Sheet (Paket Satuan) -->
    <div class="fixed inset-0 z-[60] flex items-end justify-center sm:items-center pointer-events-none overscroll-none">
      <Transition name="sheet-fade">
        <div
          v-if="showProductSheet"
          class="absolute inset-0 bg-black/45 backdrop-blur-[2px] pointer-events-auto touch-none"
          @click="closeProductSheet"
        ></div>
      </Transition>
      <Transition name="sheet-slide-up">
        <div
          v-if="showProductSheet && selectedProduct"
          role="dialog"
          aria-modal="true"
          class="relative w-full max-w-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-3xl border border-slate-200/70 dark:border-slate-800 overflow-hidden pointer-events-auto shadow-[0_-8px_32px_rgba(38,24,20,0.18)]"
        >
          <div class="sm:hidden flex justify-center pt-2.5 pb-1">
            <span class="w-10 h-1 rounded-full bg-slate-300/80 dark:bg-slate-700"></span>
          </div>
          <div class="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <h3 class="font-title text-title-md">Detail Menu</h3>
            <button
              type="button"
              @click="closeProductSheet"
              class="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition"
              aria-label="Tutup"
            >
              <span class="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
          <div class="p-4 space-y-4">
            <div class="flex gap-3.5 items-start">
              <div class="w-20 h-20 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                <LazyImage
                  v-if="selectedProduct.image"
                  :src="`${STORAGE_BASE_URL}/${selectedProduct.image}`"
                  class="w-full h-full object-cover"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-2xl">🥟</div>
              </div>
              <div class="flex-1 min-w-0">
                <h4 class="font-title text-title-md text-slate-900 dark:text-white leading-snug">{{ selectedProduct.name }}</h4>
                <p class="font-body text-body-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{{ selectedProduct.description || 'Dimsum pilihan fresh & hangat.' }}</p>
                <div class="font-label text-label-lg text-primary-600 mt-2 tabular-nums">
                  {{ formatCurrency(selectedProduct.final_price ?? selectedProduct.base_price) }}
                </div>
              </div>
            </div>
            <div class="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div class="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 rounded-full p-1">
                <button
                  type="button"
                  @click="productQty > 1 ? productQty-- : null"
                  :disabled="productQty <= 1"
                  class="w-9 h-9 rounded-full bg-white dark:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-white shadow-sm active:scale-90 disabled:opacity-40 transition"
                >−</button>
                <span class="w-7 text-center font-label text-label-lg tabular-nums">{{ productQty }}</span>
                <button
                  type="button"
                  @click="productQty < (selectedProduct.stock || 99) ? productQty++ : null"
                  :disabled="productQty >= (selectedProduct.stock || 99)"
                  class="w-9 h-9 rounded-full bg-white dark:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-white shadow-sm active:scale-90 disabled:opacity-40 transition"
                >+</button>
              </div>
              <button
                type="button"
                @click="confirmProductToCart"
                class="flex-1 h-11 rounded-full bg-[#A73400] hover:bg-[#8C2B00] text-white font-label text-label-lg shadow-sm active:scale-[0.97] transition-all tabular-nums"
              >
                Tambah · {{ formatCurrency((selectedProduct.final_price ?? selectedProduct.base_price) * productQty) }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <!-- Cart Preview Modal -->
    <CartPreviewModal
      :show="showCartPreview"
      @close="showCartPreview = false"
    />

    <!-- Floating Cart Bar -->
    <DsFloatingCartBar
      v-if="!showDetailModal && !showProductSheet"
      :total-items="cartStore.totalItems"
      :formatted-total="formatCurrency(cartStore.subtotal)"
      @preview="showCartPreview = !showCartPreview"
      @checkout="goToCheckout"
    />
  </div>
</template>

<style scoped>
.scrollbar-hide::-webkit-scrollbar {
    display: none;
}
.scrollbar-hide {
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
.sheet-fade-enter-active,
.sheet-fade-leave-active {
  transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.sheet-fade-enter-from,
.sheet-fade-leave-to {
  opacity: 0;
}
.sheet-slide-up-enter-active {
  transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.sheet-slide-up-leave-active {
  transition: transform 240ms cubic-bezier(0.4, 0, 1, 1);
  will-change: transform;
}
.sheet-slide-up-enter-from,
.sheet-slide-up-leave-to {
  transform: translateY(100%);
}

.scroll-reveal-item {
  opacity: 0;
  transform: translate3d(0, 16px, 0) scale(0.985);
  transition: opacity 0.48s cubic-bezier(0.22, 1, 0.36, 1),
              transform 0.48s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity, transform;
}
.scroll-reveal-item.is-revealed {
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
}
@media (prefers-reduced-motion: reduce) {
  .scroll-reveal-item {
    opacity: 1;
    transform: none;
    transition: none;
  }
}

@keyframes menuLogoPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}
@keyframes menuBarGlide {
  0% { transform: translateX(-110%); }
  100% { transform: translateX(220%); }
}
.menu-logo-pulse {
  animation: menuLogoPulse 1.8s ease-in-out infinite;
}
.menu-bar-glide {
  animation: menuBarGlide 1.1s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
</style>
