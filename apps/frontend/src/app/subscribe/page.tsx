"use client"
import Connect from '../../components/Connect'
import AuthForm from '../../components/AuthForm'
import Subscribe from '../../components/Subscribe'
import { useAuth } from '../../context/auth'
import { useRouter } from 'next/navigation'

export default function SubscribePage() {
  const { token } = useAuth()
  const router = useRouter()
  return (
    <main className="min-h-screen bg-hero text-white">
      <div className="container mx-auto px-6 py-8 space-y-8">
        <header className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold">Create a Subscription</h1>
          <Connect />
        </header>
        <div className="grid md:grid-cols-3 gap-6">
          <div className="card p-5 md:col-span-1">
            <h2 className="font-semibold mb-3">Sign in</h2>
            <p className="text-sm text-white/70 mb-3">Create an account to continue.</p>
            <AuthForm />
          </div>
          <div className="card p-5 md:col-span-2">
            <h2 className="font-semibold mb-3">Subscribe</h2>
            {!token ? (
              <div className="text-white/80">Please sign in to subscribe.</div>
            ) : (
              <div className="space-y-2">
                <h3 className="font-medium mb-1">Create Plan</h3>
                <div className="text-sm text-white/70 mb-2">No manual approval needed — Subscribe will auto-approve if required. Defaults to 5 USDT every 5 minutes (test).</div>
                <div className="card p-4">
                  <Subscribe onSuccess={() => router.push('/dashboard')} />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
