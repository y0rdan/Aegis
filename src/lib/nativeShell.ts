import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Keyboard, KeyboardResize } from '@capacitor/keyboard'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'

export async function bootNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  document.documentElement.classList.add('native-app')
  document.documentElement.dataset.nativePlatform = Capacitor.getPlatform()

  try {
    await StatusBar.setStyle({ style: Style.Dark })
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#070B14' })
    }
  } catch {
    // Status bar APIs are unavailable in some simulator configurations.
  }

  try {
    await Keyboard.setResizeMode({ mode: KeyboardResize.Native })
    await Keyboard.setAccessoryBarVisible({ isVisible: true })
    await Keyboard.setScroll({ isDisabled: false })
  } catch {
    // Keyboard plugin is optional if the native bridge is missing.
  }

  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back()
  }).catch(() => undefined)

  try {
    await SplashScreen.hide()
  } catch {
    // Splash auto-hide is also configured in capacitor.config.ts.
  }
}
