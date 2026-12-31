import ssl from '@vitejs/plugin-basic-ssl'
import { readFileSync } from 'node:fs'

// Vite collects JavaScript notices. Include the two bundled font licenses too.
const pagesFiles = {
  name: 'riftburn-pages-files',
  generateBundle() {
    for (const font of ['anton', 'barlow-condensed']) {
      this.emitFile({
        type: 'asset',
        fileName: 'licenses/' + font + '.txt',
        source: readFileSync('node_modules/@fontsource/' + font + '/LICENSE'),
      })
    }
    this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' })
  },
}

// The Quest preview needs HTTPS for WebXR over the local network.
export default ({ mode }) => ({
  plugins: [mode === 'quest' && ssl(), mode === 'pages' && pagesFiles],
  build: {
    rolldownOptions: { input: ['index.html', 'riftburn/index.html', 'explorer/index.html'] },
    target: 'esnext',
    assetsInlineLimit: 0,
    license: mode === 'pages' && { fileName: 'licenses.md' },
  },
})
