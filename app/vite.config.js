import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// En las páginas HTML, <i data-icono="nombre"></i> se reemplaza por su SVG al compilar: no hace falta código en el navegador.
const iconosEnHtml = {
  name: 'iconos-en-html',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/<i data-icono="([a-z0-9-]+)"(?: class="([^"]*)")?><\/i>/g, (_, nombre, clase = '') => {
      const cuerpo = readFileSync(`node_modules/lucide-static/icons/${nombre}.svg`, 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*\n\s*/g, '');
      return `<svg class="icono ${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${cuerpo}</svg>`;
    }),
  },
};

export default defineConfig({
  plugins: [iconosEnHtml],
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
