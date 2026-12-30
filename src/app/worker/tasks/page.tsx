'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Task, TaskCategory, TaskPriority, TaskStatus, User } from '@/lib/types'
import {
  CheckSquare, Clock, MapPin, Users, User as UserIcon,
  CheckCircle2, ArrowRightLeft, PackageCheck, Sparkles, Wrench,
  RefreshCw, Play, Check, AlertTriangle, AlertCircle, X, Loader2
} from 'lucide-react'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { formatDateTimeMYT, capitalize } from '@/lib/utils'

const CATEGORY_CONFIG: Record<TaskCategory, { label: string; icon: any; color: string }> = {
  stock_take: { label: 'Stock Take', icon: PackageCheck, color: 'bg-[#FDF2F4] text-[#721C24] border-[#F5C2C7]' },
  transfer_out: { label: 'Transfer Out', icon: ArrowRightLeft, color: 'bg-[#FEF9E7] text-[#856404] border-[#F3D97D]' },
  restock: { label: 'Restock', icon: RefreshCw, color: 'bg-neutral-100 text-black border-neutral-300' },
  cleaning: { label: 'Cleaning', icon: Sparkles, color: 'bg-teal-50 text-teal-800 border-teal-200' },
  maintenance: { label: 'Maintenance', icon: Wrench, color: 'bg-amber-50 text-amber-800 border-amber-200' },
  inspection: { label: 'Inspection', icon: CheckSquare, color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  general: { label: 'General', icon: CheckSquare, color: 'bg-[#F5F2F2] text-[#262122] border-[#E6E0E0]' },
}

const PRIORITY_BADGES: Record<TaskPriority, string> = {
  urgent: 'bg-rose-50 text-[#9f1239] border-rose-200 font-semibold',
  high: 'bg-[#FEF9E7] text-[#856404] border-[#F3D97D] font-semibold',
  medium: 'bg-[#FDF2F4] text-[#721C24] border-[#F5C2C7] font-medium',
  low: 'bg-[#F5F2F2] text-[#524B4C] border-[#E6E0E0] font-normal',
}

export default function WorkerTasksPage() {
  const supabase = createClient()

  const [profile, setProfile] = useState<User | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [tableExists, setTableExists] = useState(true)
  const [activeTab, setActiveTab] = useState<'active' | 'completed' | 'all'>('active')
  const [toastMessage, setToastMessage] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  // Complete modal state
  const [completingTask, setCompletingTask] = useState<Task | null>(null)
  const [completionNotes, setCompletionNotes] = useState('')
  const [completeLoading, setCompleteLoading] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // 1. Fetch current worker profile
    const { data: workerData } = await supabase
      .from('users')
      .select('*, branch:branches!users_branch_id_fkey(*)')
      .eq('id', user.id)
      .single()

    setProfile(workerData)

    if (!workerData) {
      setLoading(false)
      return
    }

    // 2. Fetch Tasks (Assigned to this worker OR branch-wide for their branch)
    let query = supabase
      .from('tasks')
      .select(`
        *,
        branch:branches(*),
        assigned_worker:users!tasks_assigned_to_fkey(id, name),
        completed_by_worker:users!tasks_completed_by_fkey(id, name)
      `)

    if (workerData.branch_id) {
      query = query.or(`assigned_to.eq.${workerData.id},and(assigned_to.is.null,branch_id.eq.${workerData.branch_id})`)
    } else {
      query = query.eq('assigned_to', workerData.id)
    }

    const { data: tasksData, error: tasksError } = await query.order('created_at', { ascending: false })

    if (tasksError) {
      if (tasksError.code === 'PGRST205' || tasksError.message.includes('tasks')) {
        setTableExists(false)
      }
      console.error('Error fetching worker tasks:', tasksError)
    } else {
      setTableExists(true)
      setTasks(tasksData || [])
    }

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Start Task
  async function handleStartTask(task: Task) {
    setActionLoading(task.id)
    const { error } = await supabase
      .from('tasks')
      .update({ status: 'in_progress' })
      .eq('id', task.id)

    setActionLoading(null)
    if (!error) {
      setToastMessage('Task started: In Progress')
      fetchData()
      setTimeout(() => setToastMessage(''), 3000)
    }
  }

  // Open Complete Dialog
  function handleOpenComplete(task: Task) {
    setCompletingTask(task)
    setCompletionNotes('')
  }

  // Submit Task Completion
  async function handleSubmitCompletion(e: React.FormEvent) {
    e.preventDefault()
    if (!completingTask || !profile) return

    setCompleteLoading(true)

    const { error } = await supabase
      .from('tasks')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        completed_by: profile.id,
        notes: completionNotes.trim() || null,
      })
      .eq('id', completingTask.id)

    setCompleteLoading(false)
    setCompletingTask(null)

    if (!error) {
      setToastMessage('Great job! Task marked as completed.')
      fetchData()
      setTimeout(() => setToastMessage(''), 3000)
    }
  }

  // Filter tasks
  const filteredTasks = tasks.filter(t => {
    if (activeTab === 'active') return t.status === 'pending' || t.status === 'in_progress'
    if (activeTab === 'completed') return t.status === 'completed'
    return true
  })

  const pendingCount = tasks.filter(t => t.status === 'pending').length
  const inProgressCount = tasks.filter(t => t.status === 'in_progress').length
  const completedCount = tasks.filter(t => t.status === 'completed').length

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 badge-green rounded-xl px-4 py-3 shadow-xl flex items-center gap-2 text-sm animate-in fade-in slide-in-from-top-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {!tableExists && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm text-amber-900">Tasks Temporarily Unavailable</div>
            <p className="text-amber-800 leading-relaxed">
              Unable to load branch tasks right now. Please refresh or contact your supervisor.
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold font-heading">My Tasks &amp; Branch Duties</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
          Operational duties assigned to you or your branch (stock take, transfer out, maintenance)
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
        <button
          onClick={() => setActiveTab('active')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'active'
              ? 'bg-[#721C24] text-white border border-[#D4AF37]/40 shadow-xs'
              : 'bg-white hover:bg-[#FAF9F9] border border-[var(--border)] text-[#524B4C]'
          }`}
        >
          <span>Active Duties</span>
          {(pendingCount + inProgressCount) > 0 && (
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              activeTab === 'active' ? 'bg-white/20 text-[#D4AF37]' : 'bg-[#FDF2F4] text-[#721C24]'
            }`}>
              {pendingCount + inProgressCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('completed')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'completed'
              ? 'bg-[#721C24] text-white border border-[#D4AF37]/40 shadow-xs'
              : 'bg-white hover:bg-[#FAF9F9] border border-[var(--border)] text-[#524B4C]'
          }`}
        >
          <span>Completed</span>
          {completedCount > 0 && (
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              activeTab === 'completed' ? 'bg-white/20 text-[#D4AF37]' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {completedCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('all')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'all'
              ? 'bg-[#721C24] text-white border border-[#D4AF37]/40 shadow-xs'
              : 'bg-white hover:bg-[#FAF9F9] border border-[var(--border)] text-[#524B4C]'
          }`}
        >
          All ({tasks.length})
        </button>
      </div>

      {/* Task Cards List */}
      {loading ? (
        <ListSkeleton count={3} />
      ) : filteredTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl glass"
          style={{ border: '1px solid var(--border)' }}>
          <CheckSquare className="w-12 h-12 mb-3" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-base font-semibold text-black">
            {activeTab === 'active' ? 'No active tasks assigned' : 'No completed tasks found'}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
            {activeTab === 'active'
              ? 'You are all caught up! When your supervisor assigns branch duties, they will appear here.'
              : 'Completed tasks will be recorded here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTasks.map(task => {
            const cat = CATEGORY_CONFIG[task.category] || CATEGORY_CONFIG.general
            const CatIcon = cat.icon
            const isCompleted = task.status === 'completed'
            const isPending = task.status === 'pending'
            const isInProgress = task.status === 'in_progress'
            const isDirectlyAssigned = task.assigned_to === profile?.id
            const isOverdue = task.due_date && new Date(task.due_date) < new Date() && !isCompleted

            return (
              <div
                key={task.id}
                className="glass rounded-2xl p-5 card-hover transition-all"
                style={{ border: '1px solid var(--border)' }}
              >
                {/* Header row */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-lg border font-semibold flex items-center gap-1 ${cat.color}`}>
                      <CatIcon className="w-3.5 h-3.5" />
                      {cat.label}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-lg border ${PRIORITY_BADGES[task.priority]}`}>
                      {capitalize(task.priority)} Priority
                    </span>
                    {isDirectlyAssigned ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-lg font-semibold bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]">
                        Assigned Directly to You
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-lg font-semibold bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]">
                        Branch-Wide Duty
                      </span>
                    )}
                  </div>

                  <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${
                    isCompleted ? 'badge-green' : isInProgress ? 'badge-burgundy' : 'badge-gold'
                  }`}>
                    {isCompleted ? 'Completed' : isInProgress ? 'In Progress' : 'Pending'}
                  </span>
                </div>

                {/* Task Title */}
                <h3 className="text-base font-bold text-black">
                  {task.title}
                </h3>

                {/* Instructions */}
                {task.description && (
                  <div className="mt-2.5 p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)] text-xs text-[#524B4C] leading-relaxed whitespace-pre-line">
                    <span className="font-semibold text-black block mb-0.5">Instructions:</span>
                    {task.description}
                  </div>
                )}

                {/* Metadata Row */}
                <div className="flex flex-wrap items-center gap-4 mt-3 pt-3 text-xs" style={{ borderTop: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                  <div className="flex items-center gap-1.5 text-black">
                    <MapPin className="w-3.5 h-3.5 text-[#721C24] flex-shrink-0" />
                    <span className="font-medium">{task.branch?.name || 'Workplace Branch'}</span>
                  </div>

                  {task.due_date && (
                    <div className={`flex items-center gap-1.5 ${isOverdue ? 'text-[#9f1239] font-semibold' : 'text-[#524B4C]'}`}>
                      <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>
                        Due: {formatDateTimeMYT(task.due_date)}
                        {isOverdue && ' (Overdue)'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Completion Details if Done */}
                {isCompleted && task.completed_at && (
                  <div className="mt-3 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900">
                    <div className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Completed by {task.completed_by_worker?.name || 'Staff'} on {formatDateTimeMYT(task.completed_at)}
                    </div>
                    {task.notes && (
                      <p className="mt-1 text-[#524B4C] italic pl-5">
                        "{task.notes}"
                      </p>
                    )}
                  </div>
                )}

                {/* Actions Row */}
                {!isCompleted && (
                  <div className="mt-4 pt-3 flex gap-2" style={{ borderTop: '1px solid var(--border)' }}>
                    {isPending && (
                      <button
                        onClick={() => handleStartTask(task)}
                        disabled={actionLoading === task.id}
                        className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-[#FDF2F4] hover:bg-[#721C24] hover:text-white text-[#721C24] border border-[#F5C2C7] transition-colors cursor-pointer shadow-2xs group"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Start Task
                      </button>
                    )}

                    <button
                      onClick={() => handleOpenComplete(task)}
                      disabled={actionLoading === task.id}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer shadow-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark as Completed
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* COMPLETE TASK CONFIRMATION MODAL */}
      {completingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="glass rounded-2xl max-w-md w-full p-6 shadow-2xl relative" style={{ border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                  <Check className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-black">Complete Task</h3>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Confirm duty fulfillment &amp; submit report
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCompletingTask(null)}
                className="p-1 rounded-lg hover:bg-[#F5F2F2] text-[#524B4C] hover:text-black transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCompletion} className="space-y-4">
              <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)] text-xs">
                <div className="font-bold text-black">{completingTask.title}</div>
                <div className="text-[11px] text-[#524B4C] mt-0.5">{completingTask.branch?.name}</div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-black">
                  Completion Notes / Inventory Count / Transfer Reference (Optional)
                </label>
                <textarea
                  rows={3}
                  value={completionNotes}
                  onChange={e => setCompletionNotes(e.target.value)}
                  placeholder="e.g. Stock take completed. Counted 50 cartons on shelf B. Discrepancy: none."
                  className="w-full text-xs"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setCompletingTask(null)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-medium bg-[#F5F2F2] hover:bg-[#E6E0E0] border border-[#D6CFD0] text-black transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={completeLoading}
                  className="flex-1 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {completeLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Confirm Completed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

