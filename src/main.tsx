import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource/space-grotesk/600.css'
import '@fontsource/space-grotesk/700.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/jetbrains-mono/500.css'
import { App } from './App'
import { installKeyboardViewport } from './lib/keyboardViewport'
import { isNativeApp } from './lib/nativeApp'
import { bootNativeShell } from './lib/nativeShell'
import { AppProvider } from './state/AppState'
import { applyAnimationsPreference } from './lib/animations'
import { initTheme } from './lib/theme'
import './index.css'

applyAnimationsPreference()
initTheme()

if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeApp()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

void bootNativeShell()
installKeyboardViewport()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
)
