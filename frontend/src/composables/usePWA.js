import { ref, onMounted } from 'vue'

const deferredPrompt = ref(null)
const isInstallable = ref(false)
const isInstalled = ref(false)

// Check if running in standalone mode (already installed as desktop/mobile app)
const checkIsInstalled = () => {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.includes('android-app://')
  )
}

if (typeof window !== 'undefined') {
  isInstalled.value = checkIsInstalled()

  window.addEventListener('beforeinstallprompt', (e) => {
    // Prevent the default mini-infobar so custom install buttons can be used
    e.preventDefault()
    deferredPrompt.value = e
    isInstallable.value = true
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt.value = null
    isInstallable.value = false
    isInstalled.value = true
    console.log('✅ Dimsum Sarang POS berhasil di-install ke desktop/layar utama!')
  })
}

export function usePWA() {
  onMounted(() => {
    isInstalled.value = checkIsInstalled()
  })

  const installPWA = async () => {
    if (!deferredPrompt.value) {
      return false
    }

    // Show the install prompt
    deferredPrompt.value.prompt()

    // Wait for the user to respond to the prompt
    const { outcome } = await deferredPrompt.value.userChoice
    console.log(`PWA install response: ${outcome}`)

    if (outcome === 'accepted') {
      deferredPrompt.value = null
      isInstallable.value = false
      return true
    }
    return false
  }

  return {
    isInstallable,
    isInstalled,
    installPWA
  }
}

