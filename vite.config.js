import ssl from '@vitejs/plugin-basic-ssl'

// The Quest preview needs HTTPS for WebXR over the local network.
export default ({ mode }) => ({
  plugins: mode === 'quest' ? [ssl()] : [],
  build: { target: 'esnext', assetsInlineLimit: 0 },
})
