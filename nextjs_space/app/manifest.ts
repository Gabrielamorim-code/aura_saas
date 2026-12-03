import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Aura - Agendamento Premium',
    short_name: 'Aura',
    description: 'Plataforma de agendamento para beleza e serviços',
    start_url: '/',
    display: 'standalone',
    background_color: '#FAFAF8',
    theme_color: '#D4AF37',
    icons: [
      {
        src: '/aura-logo-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/aura-logo-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  }
}
