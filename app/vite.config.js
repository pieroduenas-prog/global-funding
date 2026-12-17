import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5180, strictPort: true, proxy: { '/api': 'http://127.0.0.1:5181' } },
  build: {
    target: 'es2022',
    // Nada incrustado como data: o script en línea, para que la política de seguridad (CSP) no necesite excepciones
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 2500,
    rollupOptions: { input: { web: 'index.html', plataforma: 'plataforma/index.html', intranet: 'intranet/index.html', libro: 'libro-reclamaciones.html', derechos: 'datos-personales.html' } },
  },
});
