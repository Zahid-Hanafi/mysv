'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Announcement } from '@/lib/types'
import { formatDateTime } from '@/lib/utils'
import { Megaphone, Pin, Loader2 } from 'lucide-react'
import { ListSkeleton } from '@/components/ui/Skeleton'

export default function WorkerAnnouncementsPage() {
  const supabase = createClient()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: profile } = await supabase.from('users').select('sv_id').eq('id', user.id).single()

    if (!profile?.sv_id) {
      setLoading(false)
      return
    }

    const { data } = await supabase
      .from('announcements')
      .select('*')
      .eq('sv_id', profile.sv_id)
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })

    setAnnouncements(data || [])
    setLoading(false)
  }, [supabase])

  useEffect(() => { fetchData() }, [fetchData])

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Announcements</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
          Updates from your supervisor
        </p>
      </div>

      {loading ? (
        <ListSkeleton count={3} />
      ) : announcements.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 rounded-2xl glass"
          style={{ border: '1px solid var(--border)' }}>
          <Megaphone className="w-8 h-8 mb-2" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-sm font-medium">No announcements yet</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
            Check back later for updates from your supervisor
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map(a => (
            <div key={a.id} className="rounded-2xl p-5"
              style={{
                background: a.pinned ? 'var(--secondary-gold-light)' : 'var(--card)',
                border: a.pinned ? '1px solid var(--secondary-gold)' : '1px solid var(--border)',
              }}>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {a.pinned && (
                  <span className="badge-gold text-xs px-2 py-0.5 rounded-full flex items-center gap-1 font-semibold">
                    <Pin className="w-3 h-3" /> Pinned
                  </span>
                )}
                <h3 className="font-semibold text-black">{a.title}</h3>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>{a.content}</p>
              <p className="text-xs mt-3" style={{ color: 'var(--muted-foreground)' }}>
                {formatDateTime(a.created_at)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
