"use client"
import Connect from '../../components/Connect'
import Dashboard from '../../components/Dashboard'

export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-hero text-white">
      <div className="container mx-auto px-6 py-8 space-y-8">
        <header className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold">Dashboard</h1>
          <Connect />
        </header>
        <div className="card p-5">
          <Dashboard />
        </div>
      </div>
    </main>
  )
}
