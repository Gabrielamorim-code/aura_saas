import { DM_Sans, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { ChunkLoadErrorHandler } from '@/components/chunk-load-error-handler'
import { AuthProvider } from '@/components/auth-provider'
import type { Metadata, Viewport } from 'next'

export const dynamic = 'force-dynamic'

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-sans' })
const jakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-display' })
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000'),
  title: { default: 'Aura - Agendamento Premium', template: '%s | Aura' },
  description: 'Plataforma de agendamento para beleza e serviços. Agende online com praticidade e elegância.',
  icons: {
    icon: [
      { url: '/aura-logo-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/aura-logo-512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/aura-logo-192.png',
    apple: '/aura-logo-192.png',
  },
  openGraph: {
    title: 'Aura - Agendamento Premium',
    description: 'Plataforma de agendamento para beleza e serviços',
    images: ['/og-image.png'],
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Aura',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#D4AF37',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className={`${dmSans.variable} ${jakartaSans.variable} ${jetbrainsMono.variable} font-sans`}
      >
        <ThemeProvider attribute="class" forcedTheme="dark" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
          <AuthProvider>
            {children}
            <Toaster />
            <ChunkLoadErrorHandler />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
