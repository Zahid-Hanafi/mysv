import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import SVShell from '@/components/sv/SVShell'

export const dynamic = 'force-dynamic'

export default async function SVLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!profile || profile.role !== 'sv') {
    redirect('/worker/dashboard')
  }

  return <SVShell profile={profile}>{children}</SVShell>
}
