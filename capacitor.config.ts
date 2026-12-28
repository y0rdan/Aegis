import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.aegisacademy.app',
  appName: 'Aegis Academy',
  webDir: 'dist',
  backgroundColor: '#070B14',
  ios: {
    backgroundColor: '#070B14',
    contentInset: 'never',
    preferredContentMode: 'mobile',
    scheme: 'Aegis Academy',
  },
  server: {
    iosScheme: 'capacitor',
    hostname: 'localhost',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1200,
      backgroundColor: '#070B14',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#070B14',
    },
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
  },
}

export default config
