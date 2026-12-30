import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import WorkerBottomNav from '@/components/worker/WorkerBottomNav'
import WorkerTopBar from '@/components/worker/WorkerTopBar'

export const dynamic = 'force-dynamic'

export default async function WorkerLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!profile || profile.role !== 'worker') {
    redirect('/sv/dashboard')
  }

  // Deactivated worker check per spec
  if (!profile.is_active) {
    await supabase.auth.signOut()
    redirect('/login?error=deactivated')
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--black)] flex flex-col justify-between w-full">
      <div className="w-full flex flex-col">
        <WorkerTopBar profile={profile} />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-28 lg:pb-12">
          {children}
        </main>
      </div>

      <footer className="w-full bg-[var(--white)] border-t border-[var(--border)] py-4 px-6 mt-12 hidden lg:block">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--muted-foreground)]">
          <span>© 2026 MySV Workforce Operations System • All rights reserved</span>
          <span>System Status: Operational • Kuala Lumpur (UTC+8)</span>
        </div>
      </footer>

      <WorkerBottomNav />
    </div>
  )
}
