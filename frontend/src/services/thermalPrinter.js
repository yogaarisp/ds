/**
 * Thermal Printer Service
 * Support for RPN02N (58mm) and RPN02 (80mm)
 * Using ESC/POS commands via Web Bluetooth API
 * Browser-compatible implementation (no Node.js dependencies)
 */

import { useSettingsStore } from '@/stores/settings'

class ThermalPrinterService extends EventTarget {
  constructor() {
    super()
    this.device = null
    this.characteristic = null
    this.connected = false
    // Initialize from localStorage for persistence
    const savedWidth = localStorage.getItem('printer_width')
    this.printerWidth = savedWidth ? parseInt(savedWidth) : 58
    this.type = 'web' // 'web' or 'native'

    // Try to auto-connect if we're in a browser and not an Android app
    // Only if user hasn't manually disconnected previously
    // Added 500ms delay to let printer settle after a page refresh
    const shouldAutoConnect = localStorage.getItem('printer_auto_reconnect') !== 'false'
    if (!this.isAndroidApp() && this.isBluetoothSupported() && shouldAutoConnect) {
      setTimeout(() => this.autoConnect(), 500)
    }
  }

  /**
   * Check if running inside the Android APK
   */
  isAndroidApp() {
    return !!window.AndroidInterface
  }

  /**
   * Convert string to bytes for ESC/POS
   */
  stringToBytes(str) {
    const encoder = new TextEncoder()
    return encoder.encode(str)
  }

  /**
   * Create ESC/POS command bytes
   */
  createCommand(...bytes) {
    return new Uint8Array(bytes)
  }

  /**
   * Check if Web Bluetooth is supported
   */
  isBluetoothSupported() {
    return 'bluetooth' in navigator
  }

  /**
   * Detect Android browser using Web Bluetooth (not the native APK bridge)
   */
  isAndroidWebBluetooth() {
    return !this.isAndroidApp() && /Android/i.test(navigator.userAgent || '')
  }

  /**
   * Build safer write chunks for BLE printers.
   * Android browsers are more reliable when we keep chunks small
   * and prefer splitting around line feeds when possible.
   */
  buildWriteChunks(data, chunkSize, preferLineBreak = false) {
    const chunks = []
    let cursor = 0

    while (cursor < data.length) {
      let end = Math.min(cursor + chunkSize, data.length)

      if (preferLineBreak && end < data.length) {
        for (let i = end; i > cursor; i--) {
          if (data[i - 1] === 0x0A) {
            end = i
            break
          }
        }
      }

      // Guard against zero-length chunks when no line break is found.
      if (end <= cursor) {
        end = Math.min(cursor + chunkSize, data.length)
      }

      chunks.push(data.slice(cursor, end))
      cursor = end
    }

    return chunks
  }

  /**
   * Use the safest available write API for the current characteristic.
   */
  async writeChunk(chunk, preferResponse = false) {
    const characteristic = this.characteristic
    if (!characteristic) {
      throw new Error('Printer characteristic not available')
    }

    if (preferResponse && characteristic.properties?.write && typeof characteristic.writeValueWithResponse === 'function') {
      return characteristic.writeValueWithResponse(chunk)
    }

    if (!preferResponse && characteristic.properties?.writeWithoutResponse && typeof characteristic.writeValueWithoutResponse === 'function') {
      return characteristic.writeValueWithoutResponse(chunk)
    }

    if (characteristic.properties?.write && typeof characteristic.writeValueWithResponse === 'function') {
      return characteristic.writeValueWithResponse(chunk)
    }

    if (characteristic.properties?.writeWithoutResponse && typeof characteristic.writeValueWithoutResponse === 'function') {
      return characteristic.writeValueWithoutResponse(chunk)
    }

    return characteristic.writeValue(chunk)
  }

  /**
   * Universal Scan: Handles both Native (Android) and Web (Browser)
   */
  async scan() {
    if (this.isAndroidApp()) {
      try {
        const data = window.AndroidInterface.scanPrinters()
        return JSON.parse(data || '[]')
      } catch (error) {
        console.error('Scan native failed:', error)
        return []
      }
    } else {
      // Browser doesn't really have a "scan and return list" for Bluetooth
      // but we can return previously permited devices
      if ('bluetooth' in navigator && navigator.bluetooth.getDevices) {
        try {
          const devices = await navigator.bluetooth.getDevices()
          return devices.map(d => ({
            name: d.name || 'Unknown Device',
            address: d.id,
            type: 'bluetooth',
            isWebDevice: true,
            raw: d
          }))
        } catch (e) {
          return []
        }
      }
      return []
    }
  }

  /**
   * Universal Connect
   * @param {Object|null} printer - Printer object for Native or null for Web Bluetooth Picker
   */
  async connect(printer = null) {
    try {
      // PATH 1: Android APK (Native Bridge)
      if (this.isAndroidApp()) {
        if (!printer) throw new Error('Printer object is required for Native connection')

        let result = ''
        if (printer.type === 'bluetooth') {
          result = window.AndroidInterface.connectBluetoothPrinter(printer.address)
        } else {
          result = window.AndroidInterface.connectUsbPrinter()
        }

        if (result === 'SUCCESS') {
          this.connected = true
          this.type = 'native'
          this.syncNativeSettings()
          this.dispatchEvent(new CustomEvent('connection-changed', { detail: true }))
          return true
        }
        throw new Error(result)
      }

      // PATH 2: Web Browser (Web Bluetooth API)
      if (!this.isBluetoothSupported()) {
        throw new Error('Web Bluetooth tidak didukung di browser ini')
      }

      // If we have a specific web printer object (from getDevices)
      if (printer && printer.isWebDevice && printer.raw) {
        this.device = printer.raw
      } else {
        // Show browser's device picker
        this.device = await navigator.bluetooth.requestDevice({
          filters: [
            { services: ['000018f0-0000-1000-8000-00805f9b34fb'] },
            { namePrefix: 'RPN' },
            { namePrefix: 'BlueTooth Printer' },
            { namePrefix: 'MPT' }
          ],
          optionalServices: [
            '000018f0-0000-1000-8000-00805f9b34fb',
            '49535343-fe7d-4ae5-8fa9-9fafd205e455',
            '00001101-0000-1000-8000-00805f9b34fb'
          ]
        })
      }

      console.log('Connecting to:', this.device.name)

      let server = null
      let retryCount = 0
      const maxRetries = 3

      while (retryCount < maxRetries) {
        try {
          server = await this.device.gatt.connect()
          break // Success!
        } catch (err) {
          retryCount++
          if (err.name === 'NetworkError' && retryCount < maxRetries) {
            console.warn(`[Connect] Stale connection detected, retrying (${retryCount}/${maxRetries})...`)
            await new Promise(r => setTimeout(r, 1000)) // Wait 1s before retry
            continue
          }
          throw err // Rethrow if it's not a NetworkError or we've run out of retries
        }
      }

      // Try common service UUIDs
      const serviceUUIDs = ['000018f0-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455']
      let service = null

      for (const uuid of serviceUUIDs) {
        try {
          service = await server.getPrimaryService(uuid)
          if (service) break
        } catch (e) { continue }
      }

      if (!service) throw new Error('Service printer tidak ditemukan')

      // Get characteristic (auto-detect write characteristic)
      const characteristics = await service.getCharacteristics()
      this.characteristic = characteristics.find(c => c.properties.write || c.properties.writeWithoutResponse)

      if (!this.characteristic) throw new Error('Write characteristic tidak ditemukan')

      this.connected = true
      this.type = 'web'
      localStorage.setItem('printer_auto_reconnect', 'true') // Enable auto-reconnect on success
      this.dispatchEvent(new CustomEvent('connection-changed', { detail: true }))

      // Listen for disconnection — auto-reconnect
      this.device.addEventListener('gattserverdisconnected', () => {
        this.connected = false
        this.characteristic = null
        this.dispatchEvent(new CustomEvent('connection-changed', { detail: false }))

        // Auto-reconnect after UNEXPECTED disconnect (not manual)
        if (localStorage.getItem('printer_auto_reconnect') !== 'false') {
          console.warn('Printer disconnected unexpectedly, attempting auto-reconnect...')
          this._reconnectWithRetry(this.device, 5, 1000)
        } else {
          console.log('Printer disconnected manually, skipping auto-reconnect')
        }
      })

      return true
    } catch (error) {
      console.error('Failed to connect printer:', error)
      throw error
    }
  }

  /**
   * Auto-reconnect to the last used printer on page load.
   * Uses watchAdvertisements() if available, falls back to retry loop.
   */
  async autoConnect() {
    if (this.isAndroidApp() || !this.isBluetoothSupported()) return false

    // Check if auto-reconnect is globally enabled by user
    if (localStorage.getItem('printer_auto_reconnect') === 'false') {
      console.log('[AutoConnect] Auto-reconnect is disabled by user')
      return false
    }

    try {
      if (!navigator.bluetooth.getDevices) {
        console.warn('getDevices() not supported, auto-reconnect unavailable')
        return false
      }

      const devices = await navigator.bluetooth.getDevices()
      if (devices.length === 0) return false

      const device = devices[0]
      console.log('[AutoConnect] Found remembered device:', device.name)

      // Strategy 1: Use watchAdvertisements (most reliable)
      if (device.watchAdvertisements) {
        return await this._connectViaAdvertisement(device)
      }

      // Strategy 2: Direct connect with retry (fallback)
      return await this._reconnectWithRetry(device, 5, 1500)
    } catch (error) {
      console.warn('[AutoConnect] Failed:', error.message)
    }
    return false
  }

  /**
   * Wait for BLE advertisement from device, then connect.
   * This is the most reliable method for reconnecting.
   */
  _connectViaAdvertisement(device) {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        console.warn('[AutoConnect] Advertisement timeout, trying direct connect...')
        // Fallback: try direct connect
        this._reconnectWithRetry(device, 3, 1500).then(resolve).catch(() => resolve(false))
      }, 2000) // Reduced from 5s to 2s for better UX

      const onAdReceived = async () => {
        clearTimeout(timeout)
        device.removeEventListener('advertisementreceived', onAdReceived)
        try {
          if (device.watchAdvertisements) {
            // Stop watching to save battery
            const controller = new AbortController()
            controller.abort()
          }
        } catch (e) { /* ignore */ }

        console.log('[AutoConnect] Advertisement received from:', device.name)
        try {
          await this._connectToDevice(device)
          resolve(true)
        } catch (err) {
          console.warn('[AutoConnect] Connect after ad failed:', err.message)
          resolve(false)
        }
      }

      device.addEventListener('advertisementreceived', onAdReceived)

      device.watchAdvertisements({ signal: undefined }).catch((err) => {
        clearTimeout(timeout)
        console.warn('[AutoConnect] watchAdvertisements failed:', err.message)
        // Fallback to direct retry
        this._reconnectWithRetry(device, 3, 1500).then(resolve).catch(() => resolve(false))
      })
    })
  }

  /**
   * Retry connecting to a device multiple times with delay.
   */
  async _reconnectWithRetry(device, maxRetries = 5, delayMs = 1500) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[Reconnect] Attempt ${attempt}/${maxRetries}...`)
        await this._connectToDevice(device)
        console.log('[Reconnect] Success!')
        return true
      } catch (error) {
        console.warn(`[Reconnect] Attempt ${attempt} failed:`, error.message)
        if (attempt < maxRetries) {
          await new Promise(r => setTimeout(r, delayMs))
        }
      }
    }
    console.warn('[Reconnect] All attempts failed')
    return false
  }

  /**
   * Low-level: connect to a BLE device, discover services & characteristics.
   */
  async _connectToDevice(device) {
    this.device = device
    const server = await device.gatt.connect()

    const serviceUUIDs = ['000018f0-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455']
    let service = null

    for (const uuid of serviceUUIDs) {
      try {
        service = await server.getPrimaryService(uuid)
        if (service) break
      } catch (e) { continue }
    }

    if (!service) throw new Error('Service printer tidak ditemukan')

    const characteristics = await service.getCharacteristics()
    this.characteristic = characteristics.find(c => c.properties.write || c.properties.writeWithoutResponse)

    if (!this.characteristic) throw new Error('Write characteristic tidak ditemukan')

    this.connected = true
    this.type = 'web'
    localStorage.setItem('printer_auto_reconnect', 'true') // Enable auto-reconnect on success
    this.dispatchEvent(new CustomEvent('connection-changed', { detail: true }))

    // Listen for disconnection — auto-reconnect
    this.device.addEventListener('gattserverdisconnected', () => {
      this.connected = false
      this.characteristic = null
      this.dispatchEvent(new CustomEvent('connection-changed', { detail: false }))

      // Auto-reconnect after UNEXPECTED disconnect (not manual)
      if (localStorage.getItem('printer_auto_reconnect') !== 'false') {
        console.warn('Printer disconnected unexpectedly, attempting auto-reconnect...')
        this._reconnectWithRetry(this.device, 5, 1000)
      } else {
        console.log('Printer disconnected manually, skipping auto-reconnect')
      }
    })
  }

  /**
   * Helper to sync settings to Android Native
   */
  syncNativeSettings() {
    if (this.isAndroidApp() && window.AndroidInterface.setPrinterSettings) {
      window.AndroidInterface.setPrinterSettings(
        203, // DPI
        this.printerWidth === 58 ? 48.0 : 72.0, // Width MM
        this.printerWidth === 58 ? 32 : 48 // Chars per line
      )
    }
  }

  // ALIASES FOR BACKWARD COMPATIBILITY
  async scanNative() { return this.scan() }
  async connectNative(printer) { return this.connect(printer) }

  /**
   * Disconnect from printer
   */
  async disconnect() {
    // 1. Mark as manual disconnect FIRST to prevent auto-reconnect loop
    localStorage.setItem('printer_auto_reconnect', 'false')

    if (this.isAndroidApp()) {
      if (window.AndroidInterface && window.AndroidInterface.disconnectPrinter) {
        window.AndroidInterface.disconnectPrinter()
      }
      this.connected = false
      this.dispatchEvent(new CustomEvent('connection-changed', { detail: false }))
      return
    }

    if (this.device) {
      try {
        if (this.device.gatt && this.device.gatt.connected) {
          await this.device.gatt.disconnect()
        }

        // Use forget() to clear the browser permission for this device
        // This prevents the device from being "stuck" in a half-connected state
        if (typeof this.device.forget === 'function') {
          console.log('[Disconnect] Clearing device permission via forget()...')
          await this.device.forget()
        }
      } catch (err) {
        console.warn('[Disconnect] Error during cleanup:', err)
      }

      // Hard reset all internal states
      this.device = null
      this.characteristic = null
      this.connected = false
      this.dispatchEvent(new CustomEvent('connection-changed', { detail: false }))
      console.log('[Disconnect] Printer state cleared successfully')
    }
  }

  /**
   * Set printer width (58mm or 80mm)
   */
  setPrinterWidth(width) {
    this.printerWidth = parseInt(width)
    localStorage.setItem('printer_width', width)

    // If already connected natively, update the settings in the bridge
    if (this.connected && this.type === 'native' && this.isAndroidApp()) {
      try {
        window.AndroidInterface.setPrinterSettings(
          203, // DPI
          this.printerWidth === 58 ? 48.0 : 72.0, // Width MM
          this.printerWidth === 58 ? 32 : 48 // Chars per line
        )
      } catch (e) {
        console.error('Failed to sync printer settings:', e)
      }
    }
  }

  /**
   * Send raw data to printer
   */
  async sendData(data) {
    if (!this.connected || !this.characteristic) {
      throw new Error('Printer not connected')
    }

    try {
      const isAndroidWeb = this.isAndroidWebBluetooth()
      const chunkSize = isAndroidWeb ? 96 : 512
      const delayMs = isAndroidWeb ? 180 : 50
      const initialDelayMs = isAndroidWeb ? 250 : 0
      const finalDelayMs = isAndroidWeb ? 300 : 0
      const preferLineBreak = isAndroidWeb
      const preferResponse = isAndroidWeb
      const chunks = this.buildWriteChunks(data, chunkSize, preferLineBreak)

      if (initialDelayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, initialDelayMs))
      }

      for (const chunk of chunks) {
        await this.writeChunk(chunk, preferResponse)
        await new Promise(resolve => setTimeout(resolve, delayMs))
      }

      if (finalDelayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, finalDelayMs))
      }
    } catch (error) {
      console.error('Failed to send data:', error)
      throw error
    }
  }

  /**
   * Print receipt
   */
  async printReceipt(receiptData) {
    console.log('🖨️ Thermal printer receiving receiptData:', receiptData);
    try {
      if (this.isAndroidApp() && this.type === 'native') {
        const text = this.generateNativeFormattedText(receiptData)
        console.log('📄 Native formatted text:', text);
        const result = window.AndroidInterface.printFormattedText(text)
        if (result !== 'SUCCESS') throw new Error(result)
        return true
      }

      const buffer = await this.generateReceiptBuffer(receiptData)
      await this.sendData(buffer)
      console.log('Receipt printed successfully')
      return true
    } catch (error) {
      console.error('Failed to print receipt:', error)
      throw error
    }
  }

  /**
   * Generate Native Formatted Text for ESCPOS-ThermalPrinter-Android library
   */
  generateNativeFormattedText(data) {
    const settingsStore = useSettingsStore()
    const storeName = data.storeName || settingsStore.storeName || 'DIMSUM SARANG'
    const storeAddress = data.storeAddress || settingsStore.settings.store_address || ''
    const storePhone = data.storePhone || settingsStore.settings.store_phone || ''
    const storeLogo = settingsStore.storeLogo

    const charsPerLine = this.printerWidth === 58 ? 32 : 48
    const divider = '[C]' + '-'.repeat(charsPerLine) + '\n'
    const isSmall = this.printerWidth === 58
    let t = ''

    const sanitize = (value) => String(value ?? '')
      .replace(/\s+/g, ' ')
      .replace(/[<>[\]]/g, '')
      .trim()

    const centerText = (value) => {
      const text = sanitize(value)
      if (!text) return ''
      const leftPad = Math.max(0, Math.floor((charsPerLine - text.length) / 2))
      return ' '.repeat(leftPad) + text
    }

    const wrapText = (value, maxWidth = charsPerLine) => {
      const text = sanitize(value)
      if (!text) return []

      const words = text.split(' ')
      const lines = []
      let current = ''

      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word
        if (candidate.length <= maxWidth) {
          current = candidate
          continue
        }

        if (current) lines.push(current)

        if (word.length <= maxWidth) {
          current = word
          continue
        }

        for (let i = 0; i < word.length; i += maxWidth) {
          const chunk = word.slice(i, i + maxWidth)
          if (chunk.length === maxWidth) {
            lines.push(chunk)
          } else {
            current = chunk
          }
        }
      }

      if (current) lines.push(current)
      return lines
    }

    const addWrappedLine = (value, {
      align = 'L',
      bold = false,
      size = null,
      width = charsPerLine
    } = {}) => {
      const lines = wrapText(value, width)
      if (!lines.length) return

      lines.forEach(line => {
        let prefix = `[${align}]`
        if (bold) prefix += '<b>'
        if (size) prefix += `<font size='${size}'>`

        let suffix = ''
        if (size) suffix += '</font>'
        if (bold) suffix += '</b>'

        t += `${prefix}${line}${suffix}\n`
      })
    }

    const addAlignedLine = (label, value, { bold = false } = {}) => {
      const left = sanitize(label)
      const right = sanitize(value)
      const maxLeftWidth = Math.max(8, charsPerLine - right.length - 1)
      const leftLines = wrapText(left, maxLeftWidth)

      if (!leftLines.length) {
        t += `${bold ? '[L]<b>' : '[L]'}${right}${bold ? '</b>' : ''}\n`
        return
      }

      leftLines.forEach((line, index) => {
        if (index === leftLines.length - 1) {
          const spaces = ' '.repeat(Math.max(1, charsPerLine - line.length - right.length))
          if (bold) {
            t += `[L]<b>${line}${spaces}${right}</b>\n`
          } else {
            t += `[L]${line}${spaces}${right}\n`
          }
        } else if (bold) {
          t += `[L]<b>${line}</b>\n`
        } else {
          t += `[L]${line}\n`
        }
      })
    }

    if (isSmall) {
      addWrappedLine(centerText(storeName), { bold: true, size: 'small' })
      if (storeAddress) addWrappedLine(centerText(storeAddress), { size: 'small' })
      if (storePhone) addWrappedLine(centerText(`WA: ${storePhone}`), { size: 'small' })
    } else {
      addWrappedLine(storeName.toUpperCase(), { align: 'C', bold: true, size: 'small' })
      if (storeAddress) addWrappedLine(storeAddress, { align: 'C', size: 'small' })
      if (storePhone) addWrappedLine(`WA: ${storePhone}`, { align: 'C', size: 'small' })
    }

    t += divider
    addWrappedLine(`No: ${data.transactionNumber || '-'}`)
    addWrappedLine(`Tanggal: ${data.date || '-'}`)
    addWrappedLine(`Kasir: ${data.cashier || '-'}`)
    if (data.tableName) addWrappedLine(`Meja: ${data.tableName}`)
    if (data.customerName) addWrappedLine(`Customer: ${data.customerName}`)

    t += divider
    data.items.forEach(item => {
      console.log('📝 Native format item:', { 
        item,
        name: item.name,
        frozen: item.frozen, 
        is_frozen: item.is_frozen,
        name_has_frozen: item.name.includes('FROZEN'),
        name_has_parentheses_frozen: item.name.includes('(Frozen)')
      });
      let itemName = item.name
      // Clean any existing frozen markers first
      itemName = itemName.replace(/\s*\[FROZEN\]/gi, '').replace(/\s*\(FROZEN\)/gi, '').replace(/\s*frozen\b/gi, '').trim();
      const isFrozen = item.frozen || item.is_frozen || item.name.includes('FROZEN') || item.name.includes('(Frozen)')
      if (isFrozen) {
        itemName += ' frozen'
      }
      console.log('📝 Final itemName (native):', itemName);
      addWrappedLine(itemName, { bold: true })
      addAlignedLine(`${item.quantity} x ${this.formatCurrency(item.price)}`, this.formatCurrency(item.subtotal))
    })

    t += divider
    addAlignedLine('Subtotal:', this.formatCurrency(data.subtotal))
    if (data.discount > 0) addAlignedLine('Diskon:', `-${this.formatCurrency(data.discount)}`)
    if (data.tax > 0) addAlignedLine('Pajak:', this.formatCurrency(data.tax))
    addAlignedLine('TOTAL:', this.formatCurrency(data.total), { bold: true })
    addAlignedLine('Metode:', data.paymentMethod || 'Cash')
    t += '\n'
    addAlignedLine('Bayar:', this.formatCurrency(data.paid))
    if (data.change > 0) addAlignedLine('Kembali:', this.formatCurrency(data.change))
    t += divider

    if (isSmall) {
      addWrappedLine(centerText('Terima Kasih'))
      addWrappedLine(centerText('Selamat Menikmati!'))
    } else {
      addWrappedLine('Terima Kasih', { align: 'C' })
      addWrappedLine('Selamat Menikmati!', { align: 'C' })
    }

    return t
  }

  /**
   * Generate ESC/POS buffer for receipt
   */
  /**
   * Convert image URL to ESC/POS bitmap (simplified)
   * Note: This requires the image to be loaded and converted to 1-bit black and white
   */
  async imageToEscPos(imageUrl, maxWidth = 384, printerWidth = 58) {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      const img = new Image()
      img.crossOrigin = 'anonymous'
      
      img.onload = () => {
        // Resize image to fit printer width
        let width = Math.min(img.width, maxWidth)
        let height = Math.floor(img.height * (width / img.width))
        
        // Determine target width based on printer
        const targetWidth = printerWidth === 58 ? 384 : 576
        // Calculate padding to center the image
        const paddingLeft = Math.floor((targetWidth - width) / 2)
        const adjustedWidth = targetWidth
        
        canvas.width = adjustedWidth
        canvas.height = height
        
        // Fill with white first
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, adjustedWidth, height)
        
        // Draw image in the center
        ctx.drawImage(img, paddingLeft, 0, width, height)
        
        // Convert to 1-bit bitmap
        const imageData = ctx.getImageData(0, 0, adjustedWidth, height)
        const pixels = imageData.data
        const bytesPerLine = Math.ceil(adjustedWidth / 8)
        const bitmap = []
        
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < bytesPerLine; x++) {
            let byte = 0
            for (let bit = 0; bit < 8; bit++) {
              const px = x * 8 + bit
              if (px < adjustedWidth) {
                const i = (y * adjustedWidth + px) * 4
                const r = pixels[i]
                const g = pixels[i + 1]
                const b = pixels[i + 2]
                const a = pixels[i + 3]
                // Convert to grayscale and threshold (invert for black on white)
                const gray = (r + g + b) / 3
                if (a > 128 && gray < 128) {
                  byte |= (1 << (7 - bit))
                }
              }
            }
            bitmap.push(byte)
          }
        }
        
        // ESC/POS commands for bitmap
        const commands = []
        const ESC = 0x1B
        const GS = 0x1D
        
        // Select bit-image mode (GS v 0)
        commands.push(GS, 0x76, 0x30, 0x00)
        
        // xL xH yL yH (width and height in bytes)
        const xL = bytesPerLine % 256
        const xH = Math.floor(bytesPerLine / 256)
        const yL = height % 256
        const yH = Math.floor(height / 256)
        commands.push(xL, xH, yL, yH)
        
        // Add bitmap data
        commands.push(...bitmap)
        
        resolve(commands)
      }
      
      img.onerror = (err) => {
        reject(err)
      }
      
      img.src = imageUrl
    })
  }

  async generateReceiptBuffer(data) {
    const encoder = new TextEncoder()
    const ESC = 0x1B
    const GS = 0x1D

    // Get store info from settings
    const settingsStore = useSettingsStore()
    const storeName = data.storeName || settingsStore.storeName || 'DIMSUM SARANG'
    const storeAddress = data.storeAddress || settingsStore.settings.store_address || ''
    const storePhone = data.storePhone || settingsStore.settings.store_phone || ''
    const storeLogo = settingsStore.storeLogo

    const commands = []

    // Initialize printer
    commands.push(ESC, 0x40) // ESC @ - Initialize

    // Set character code table (Indonesia/International)
    commands.push(ESC, 0x74, 0x00)

    // Add store logo if available
    if (storeLogo) {
      try {
        const logoCommands = await this.imageToEscPos(storeLogo, 200, this.printerWidth)
        commands.push(...logoCommands)
        commands.push(0x0A)
      } catch (err) {
        console.error('Failed to load logo:', err)
      }
    }

    // Helper to wrap text for ESC/POS
    const wrapTextEscPos = (text, maxWidth) => {
      const sanitized = String(text ?? '').replace(/\s+/g, ' ').trim()
      if (!sanitized) return []
      
      const words = sanitized.split(' ')
      const lines = []
      let current = ''
      
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word
        if (candidate.length <= maxWidth) {
          current = candidate
          continue
        }
        
        if (current) lines.push(current)
        
        if (word.length <= maxWidth) {
          current = word
          continue
        }
        
        for (let i = 0; i < word.length; i += maxWidth) {
          const chunk = word.slice(i, i + maxWidth)
          if (chunk.length === maxWidth) {
            lines.push(chunk)
          } else {
            current = chunk
          }
        }
      }
      
      if (current) lines.push(current)
      return lines
    }

    const maxChars = this.printerWidth === 58 ? 32 : 48
    const pad = (txt) => ' '.repeat(Math.max(0, Math.floor((maxChars - txt.length) / 2)))

    // Center everything in header
    if (this.printerWidth === 58) {
      commands.push(ESC, 0x61, 0x00) // Left align for manual padding

      // Store name (normal size, same as address)
      commands.push(ESC, 0x45, 0x01) // Bold
      wrapTextEscPos(storeName, maxChars).forEach(line => {
        commands.push(...encoder.encode(pad(line) + line + '\n'))
      })
      commands.push(ESC, 0x45, 0x00) // Reset bold

      // Address & WA
      if (storeAddress) {
        wrapTextEscPos(storeAddress, maxChars).forEach(line => {
          commands.push(...encoder.encode(pad(line) + line + '\n'))
        })
      }
      if (storePhone) {
        const waText = `WA: ${storePhone}`
        wrapTextEscPos(waText, maxChars).forEach(line => {
          commands.push(...encoder.encode(pad(line) + line + '\n'))
        })
      }
    } else {
      commands.push(ESC, 0x61, 0x01) // Center align
      commands.push(ESC, 0x45, 0x01) // Bold
      wrapTextEscPos(storeName, maxChars).forEach(line => {
        commands.push(...encoder.encode(line + '\n'))
      })
      commands.push(ESC, 0x45, 0x00) // Reset bold

      if (storeAddress) {
        wrapTextEscPos(storeAddress, maxChars).forEach(line => {
          commands.push(...encoder.encode(line + '\n'))
        })
      }
      if (storePhone) {
        const waText = `WA: ${storePhone}`
        wrapTextEscPos(waText, maxChars).forEach(line => {
          commands.push(...encoder.encode(line + '\n'))
        })
      }
    }

    // Separator line
    commands.push(ESC, 0x61, 0x00) // Left align
    commands.push(...encoder.encode('-'.repeat(this.printerWidth === 58 ? 32 : 48)))
    commands.push(0x0A)

    // Transaction info
    commands.push(...encoder.encode(`No: ${data.transactionNumber || '-'}`))
    commands.push(0x0A)
    commands.push(...encoder.encode(`Tanggal: ${data.date || '-'}`))
    commands.push(0x0A)
    commands.push(...encoder.encode(`Kasir: ${data.cashier || '-'}`))
    commands.push(0x0A)

    if (data.tableName) {
      commands.push(...encoder.encode(`Meja: ${data.tableName}`))
      commands.push(0x0A)
    }

    if (data.customerName) {
      commands.push(...encoder.encode(`Customer: ${data.customerName}`))
      commands.push(0x0A)
    }

    // Separator
    commands.push(...encoder.encode('-'.repeat(this.printerWidth === 58 ? 32 : 48)))
    commands.push(0x0A)

    // Items
    data.items.forEach(item => {
      console.log('📄 ESC/POS item:', { 
        item,
        name: item.name,
        frozen: item.frozen, 
        is_frozen: item.is_frozen,
        name_has_frozen: item.name.includes('FROZEN'),
        name_has_parentheses_frozen: item.name.includes('(Frozen)')
      });
      // Item name
      let itemName = item.name
      // Clean any existing frozen markers first
      itemName = itemName.replace(/\s*\[FROZEN\]/gi, '').replace(/\s*\(FROZEN\)/gi, '').replace(/\s*frozen\b/gi, '').trim();
      const isFrozen = item.frozen || item.is_frozen || item.name.includes('FROZEN') || item.name.includes('(Frozen)')
      if (isFrozen) {
        itemName += ' frozen'
      }
      console.log('📄 Final itemName (ESC/POS):', itemName);
      commands.push(...encoder.encode(itemName))
      commands.push(0x0A)

      // Quantity x Price = Subtotal
      const qtyPrice = `  ${item.quantity} x ${this.formatCurrency(item.price)}`
      const subtotal = this.formatCurrency(item.subtotal)
      const spaces = ' '.repeat(Math.max(1, (this.printerWidth === 58 ? 32 : 48) - qtyPrice.length - subtotal.length))
      commands.push(...encoder.encode(`${qtyPrice}${spaces}${subtotal}`))
      commands.push(0x0A)
    })

    // Separator
    commands.push(...encoder.encode('-'.repeat(this.printerWidth === 58 ? 32 : 48)))
    commands.push(0x0A)

    // Totals
    this.addLine(commands, encoder, 'Subtotal:', this.formatCurrency(data.subtotal))

    if (data.discount > 0) {
      this.addLine(commands, encoder, 'Diskon:', `-${this.formatCurrency(data.discount)}`)
    }

    if (data.tax > 0) {
      this.addLine(commands, encoder, 'Pajak:', this.formatCurrency(data.tax))
    }

    // Grand total - Bold
    commands.push(ESC, 0x45, 0x01) // Bold on
    this.addLine(commands, encoder, 'TOTAL:', this.formatCurrency(data.total))
    commands.push(ESC, 0x45, 0x00) // Bold off

    this.addLine(commands, encoder, 'Metode:', data.paymentMethod || 'Cash')

    // Payment info
    commands.push(0x0A)
    this.addLine(commands, encoder, 'Bayar:', this.formatCurrency(data.paid))
    if (data.change > 0) {
      this.addLine(commands, encoder, 'Kembali:', this.formatCurrency(data.change))
    }

    // Footer
    commands.push(0x0A)
    if (this.printerWidth === 58) {
      commands.push(ESC, 0x61, 0x00) // Left align for manual padding
      const pad = (txt) => ' '.repeat(Math.max(0, Math.floor((32 - txt.length) / 2)))
      commands.push(...encoder.encode(pad('Terima Kasih') + 'Terima Kasih\n'))
      commands.push(...encoder.encode(pad('Selamat Menikmati!') + 'Selamat Menikmati!\n'))
    } else {
      commands.push(ESC, 0x61, 0x01) // Center align
      commands.push(...encoder.encode('Terima Kasih\n'))
      commands.push(...encoder.encode('Selamat Menikmati!\n'))
    }

    // QR Code (optional - if transaction has QR)
    if (data.qrCode) {
      // QR Code commands here
    }

    // Cut paper
    commands.push(0x0A) // Reduced from 0x0A, 0x0A
    commands.push(GS, 0x56, 0x00) // Full cut

    return new Uint8Array(commands)
  }

  /**
   * Helper: Add line with label and value
   */
  addLine(commands, encoder, label, value) {
    const spaces = ' '.repeat(Math.max(1, (this.printerWidth === 58 ? 32 : 48) - label.length - value.length))
    commands.push(...encoder.encode(`${label}${spaces}${value}`))
    commands.push(0x0A)
  }

  /**
   * Format currency
   */
  formatCurrency(value) {
    const formatted = new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value)

    // Replace non-breaking space (NBSP) with regular space to avoid printer encoding issues
    return formatted.replace(/\s/g, ' ')
  }

  /**
   * Test print
   */
  async testPrint() {
    const testData = {
      storeName: 'TEST SUCCESS',
      storeAddress: 'Printer terhubung dengan baik',
      storePhone: '',
      transactionNumber: 'CONFIRMED',
      date: new Date().toLocaleString('id-ID'),
      cashier: 'System',
      tableName: 'Native-Bridge',
      items: [
        { name: 'Connection Test', quantity: 1, price: 0, subtotal: 0 },
        { name: 'Print Status: OK', quantity: 1, price: 0, subtotal: 0 }
      ],
      subtotal: 0,
      discount: 0,
      tax: 0,
      total: 0,
      paid: 0,
      change: 0,
      paymentMethod: 'Test'
    }

    await this.printReceipt(testData)
  }
}

// Export singleton instance
export const thermalPrinter = new ThermalPrinterService()
export default thermalPrinter
