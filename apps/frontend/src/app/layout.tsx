import './globals.css'
import type { Metadata } from 'next'
import { AuthProvider } from '../context/auth'
import Providers from './providers'

export const metadata: Metadata = {
  title: 'USDT Subscriptions (BSC Testnet)',
  description: 'MVP autopay via pre-approval',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <Providers>
            {children}
          </Providers>
        </AuthProvider>
      </body>
    </html>
  )
}
