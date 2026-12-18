import ssl from '@vitejs/plugin-basic-ssl'
export default ({mode})=>({plugins:mode==='quest'?[ssl()]:[],build:{target:'esnext',assetsInlineLimit:0}})
