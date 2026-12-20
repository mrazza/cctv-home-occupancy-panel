// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  
  // Custom styling system import
  css: ['~/assets/css/main.css'],

  // App head settings (Favicon, SEO, and viewport)
  app: {
    head: {
      title: 'CCTV Home Occupancy Panel',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'A high-performance, real-time presence monitoring and occupancy reconciliation dashboard designed exclusively as a companion for cctv-home-occupancy.' },
        { name: 'theme-color', content: '#0a0a0f' }
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap'
        }
      ]
    }
  },

  // Runtime configuration — override via NUXT_* env vars at runtime
  // (e.g. NUXT_API_BASE_URL, NUXT_API_TOKEN, NUXT_PUBLIC_PANEL_TITLE, NUXT_PUBLIC_CCTV_REFRESH_INTERVAL)
  runtimeConfig: {
    apiBaseUrl: 'http://localhost:8000',
    apiToken: '',
    public: {
      panelTitle: 'CCTV OCCUPANCY PANEL',
      cctvRefreshInterval: 2000,
      statusPollInterval: 3000,
      eventsPollInterval: 5000
    }
  }
})
