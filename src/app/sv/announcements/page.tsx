'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Announcement } from '@/lib/types'
import { formatDateTime } from '@/lib/utils'
import { Megaphone, Plus, X, Pin, Loader2, Trash2, AlertCircle } from 'lucide-react'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export default function SVAnnouncementsPage() {
  const supabase = createClient()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [form, setForm] = useState({ title: '', content: '', pinned: false })

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data } = await supabase
      .from('announcements')
      .select('*')
      .eq('sv_id', user.id)
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })

    setAnnouncements(data || [])
    setLoading(false)
  }, [supabase])

  useEffect(() => { fetchData() }, [fetchData])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setFormLoading(true)
    setError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { error } = await supabase.from('announcements').insert({
      sv_id: user.id,
      title: form.title,
      content: form.content,
      pinned: form.pinned,
    })

    if (error) {
      setError(error.message)
    } else {
      setSuccess('Announcement posted!')
      setShowForm(false)
      setForm({ title: '', content: '', pinned: false })
      fetchData()
      setTimeout(() => setSuccess(''), 3000)
    }
    setFormLoading(false)
  }

  async function handleTogglePin(a: Announcement) {
    await supabase.from('announcements').update({ pinned: !a.pinned }).eq('id', a.id)
    fetchData()
  }

  async function executeDelete(id: string) {
    setDeleteLoading(true)
    await supabase.from('announcements').delete().eq('id', id)
    fetchData()
    setDeleteLoading(false)
    setDeleteConfirmId(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Announcements</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Post updates and notices to your team
          </p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold shadow-xs"
          style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'white', border: '1px solid rgba(212, 175, 55, 0.45)' }}
        >
          <Plus className="w-4 h-4 text-[#D4AF37]" /> Post
        </button>
      </div>

      {success && <div className="badge-green rounded-xl px-4 py-3 text-sm">{success}</div>}

      {loading ? (
        <ListSkeleton count={3} />
      ) : announcements.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl glass"
          style={{ border: '1px solid var(--border)' }}>
          <Megaphone className="w-10 h-10 mb-3" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-sm font-medium">No announcements yet</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>Post your first announcement</p>
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map(a => (
            <div key={a.id} className="rounded-2xl p-5"
              style={{
                background: a.pinned ? 'var(--secondary-gold-light)' : 'var(--card)',
                border: a.pinned ? '1px solid var(--secondary-gold)' : '1px solid var(--border)',
              }}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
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
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => handleTogglePin(a)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                    style={{
                      background: a.pinned ? 'var(--primary-burgundy)' : 'var(--accent)',
                      border: a.pinned ? '1px solid var(--secondary-gold)' : '1px solid var(--border)',
                      color: a.pinned ? 'var(--secondary-gold)' : 'var(--muted-foreground)'
                    }}
                    title={a.pinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setDeleteConfirmId(a.id)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-rose-100 transition-colors"
                    style={{ background: '#fff1f2', border: '1px solid #fecdd3', color: '#9f1239' }}
                    title="Delete Announcement"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create announcement modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl p-6" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold">Post Announcement</h2>
              <button onClick={() => { setShowForm(false); setError('') }}
                style={{ background: 'none', border: 'none', color: 'var(--muted-foreground)' }}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted-foreground)' }}>Title *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="Announcement title"
                  required
                  maxLength={100}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted-foreground)' }}>Content *</label>
                <textarea
                  value={form.content}
                  onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                  placeholder="Write your announcement here..."
                  rows={5}
                  required
                  style={{ resize: 'vertical' }}
                />
              </div>

              <label className="flex items-center gap-3 cursor-pointer">
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={form.pinned}
                    onChange={e => setForm(f => ({ ...f, pinned: e.target.checked }))}
                    className="sr-only"
                  />
                  <div className="w-10 h-5 rounded-full transition-colors"
                    style={{ background: form.pinned ? 'var(--primary-burgundy)' : 'var(--border)' }}>
                    <div className="w-4 h-4 bg-white rounded-full transition-transform mt-0.5"
                      style={{ marginLeft: form.pinned ? '1.25rem' : '0.125rem' }} />
                  </div>
                </div>
                <div>
                  <span className="text-sm font-medium">Pin to top</span>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Pinned posts appear first</p>
                </div>
              </label>

              {error && (
                <div className="flex items-start gap-2 badge-red rounded-xl px-3 py-2.5 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /> {error}
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => { setShowForm(false); setError('') }}
                  className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                  style={{ background: 'var(--accent)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
                  Cancel
                </button>
                <button type="submit" disabled={formLoading}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'white', border: '1px solid rgba(212, 175, 55, 0.45)' }}>
                  {formLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Post Announcement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!deleteConfirmId}
        onClose={() => setDeleteConfirmId(null)}
        onConfirm={() => {
          if (deleteConfirmId) executeDelete(deleteConfirmId)
        }}
        title="Delete Announcement"
        description="Are you sure you want to permanently delete this announcement? This action cannot be reversed."
        variant="danger"
        confirmText="Delete Notice"
        loading={deleteLoading}
      />
    </div>
  )
}

