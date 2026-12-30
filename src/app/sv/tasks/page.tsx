'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Task, TaskCategory, TaskPriority, TaskStatus, Branch, User } from '@/lib/types'
import {
  CheckSquare, Plus, Search, X, Loader2, Calendar, MapPin,
  Users, User as UserIcon, Clock, AlertTriangle, AlertCircle,
  CheckCircle2, ArrowRightLeft, PackageCheck, Sparkles, Wrench,
  RefreshCw, Trash2, Edit2, Check
} from 'lucide-react'
import { GridSkeleton } from '@/components/ui/Skeleton'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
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

export default function SVTasksPage() {
  const supabase = createClient()

  const [tasks, setTasks] = useState<Task[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [workers, setWorkers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [tableExists, setTableExists] = useState(true)

  // Filters
  const [search, setSearch] = useState('')
  const [filterBranch, setFilterBranch] = useState('all')
  const [filterWorker, setFilterWorker] = useState('all')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterCategory, setFilterCategory] = useState<string>('all')

  // Create / Edit Modal State
  const [showModal, setShowModal] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formCategory, setFormCategory] = useState<TaskCategory>('stock_take')
  const [formPriority, setFormPriority] = useState<TaskPriority>('medium')
  const [formBranchId, setFormBranchId] = useState('')
  const [formSpecificWorker, setFormSpecificWorker] = useState(false)
  const [formAssignedTo, setFormAssignedTo] = useState('')
  const [formDueDate, setFormDueDate] = useState('')
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')

  // Action states
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState('')
  const [deleteConfirmTask, setDeleteConfirmTask] = useState<Task | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // 1. Fetch Branches & Workers in parallel
    const [{ data: branchesData }, { data: workersData }] = await Promise.all([
      supabase.from('branches').select('*').eq('sv_id', user.id).order('name'),
      supabase.from('users').select('*, branch:branches!users_branch_id_fkey(*)').eq('sv_id', user.id).eq('role', 'worker').order('name'),
    ])

    setBranches(branchesData || [])
    setWorkers(workersData || [])

    // 2. Fetch Tasks
    const { data: tasksData, error: tasksError } = await supabase
      .from('tasks')
      .select(`
        *,
        branch:branches(*),
        assigned_worker:users!tasks_assigned_to_fkey(id, name, email, phone),
        completed_by_worker:users!tasks_completed_by_fkey(id, name)
      `)
      .eq('sv_id', user.id)
      .order('created_at', { ascending: false })

    if (tasksError) {
      if (tasksError.code === 'PGRST205' || tasksError.message.includes('tasks')) {
        setTableExists(false)
      }
      console.error('Error fetching tasks:', tasksError)
    } else {
      setTableExists(true)
      setTasks(tasksData || [])
    }

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter workers dynamically based on selected branch in modal
  const branchFilteredWorkers = workers.filter(w => !formBranchId || w.branch_id === formBranchId)

  // Handle open create modal
  function handleOpenCreate() {
    setEditingTask(null)
    setFormTitle('')
    setFormDescription('')
    setFormCategory('stock_take')
    setFormPriority('medium')
    setFormBranchId(branches[0]?.id || '')
    setFormSpecificWorker(false)
    setFormAssignedTo('')
    setFormDueDate('')
    setFormError('')
    setShowModal(true)
  }

  // Handle open edit modal
  function handleOpenEdit(task: Task) {
    setEditingTask(task)
    setFormTitle(task.title)
    setFormDescription(task.description || '')
    setFormCategory(task.category)
    setFormPriority(task.priority)
    setFormBranchId(task.branch_id)
    setFormSpecificWorker(!!task.assigned_to)
    setFormAssignedTo(task.assigned_to || '')
    setFormDueDate(task.due_date ? task.due_date.slice(0, 16) : '')
    setFormError('')
    setShowModal(true)
  }

  // Submit create or edit
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formTitle.trim()) {
      setFormError('Task title is required')
      return
    }
    if (!formBranchId) {
      setFormError('Please select a branch location')
      return
    }

    setFormLoading(true)
    setFormError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const payload = {
      sv_id: user.id,
      branch_id: formBranchId,
      assigned_to: formSpecificWorker && formAssignedTo ? formAssignedTo : null,
      title: formTitle.trim(),
      description: formDescription.trim() || null,
      category: formCategory,
      priority: formPriority,
      due_date: formDueDate ? new Date(formDueDate).toISOString() : null,
    }

    if (editingTask) {
      const { error } = await supabase
        .from('tasks')
        .update(payload)
        .eq('id', editingTask.id)

      if (error) {
        setFormError(error.message)
        setFormLoading(false)
        return
      }
      setToastMessage('Task updated successfully')
    } else {
      const { error } = await supabase
        .from('tasks')
        .insert([{ ...payload, status: 'pending' }])

      if (error) {
        setFormError(error.message)
        setFormLoading(false)
        return
      }
      setToastMessage('Task created and assigned')
    }

    setShowModal(false)
    setFormLoading(false)
    fetchData()
    setTimeout(() => setToastMessage(''), 3000)
  }

  // Quick Status Transition (e.g. Mark Completed)
  async function handleUpdateStatus(task: Task, newStatus: TaskStatus) {
    setActionLoading(task.id)
    const { data: { user } } = await supabase.auth.getUser()

    const updateData: Partial<Task> = {
      status: newStatus,
      completed_at: newStatus === 'completed' ? new Date().toISOString() : null,
      completed_by: newStatus === 'completed' ? user?.id : null,
    }

    const { error } = await supabase
      .from('tasks')
      .update(updateData)
      .eq('id', task.id)

    setActionLoading(null)
    if (!error) {
      fetchData()
      setToastMessage(`Task marked as ${newStatus}`)
      setTimeout(() => setToastMessage(''), 3000)
    }
  }

  // Delete Task
  async function handleDeleteTask(task: Task) {
    setActionLoading(task.id)
    const { error } = await supabase.from('tasks').delete().eq('id', task.id)
    setActionLoading(null)
    setDeleteConfirmTask(null)
    if (!error) {
      setToastMessage('Task deleted')
      fetchData()
      setTimeout(() => setToastMessage(''), 3000)
    }
  }

  // Filtered Tasks
  const filteredTasks = tasks.filter(t => {
    if (search) {
      const q = search.toLowerCase()
      const matchTitle = t.title.toLowerCase().includes(q)
      const matchDesc = t.description?.toLowerCase().includes(q)
      const matchWorker = t.assigned_worker?.name.toLowerCase().includes(q)
      const matchBranch = t.branch?.name.toLowerCase().includes(q)
      if (!matchTitle && !matchDesc && !matchWorker && !matchBranch) return false
    }
    if (filterBranch !== 'all' && t.branch_id !== filterBranch) return false
    if (filterWorker === 'branch_wide' && t.assigned_to !== null) return false
    if (filterWorker !== 'all' && filterWorker !== 'branch_wide' && t.assigned_to !== filterWorker) return false
    if (filterStatus !== 'all' && t.status !== filterStatus) return false
    if (filterCategory !== 'all' && t.category !== filterCategory) return false
    return true
  })

  // KPI counts
  const totalCount = tasks.length
  const pendingCount = tasks.filter(t => t.status === 'pending').length
  const inProgressCount = tasks.filter(t => t.status === 'in_progress').length
  const completedCount = tasks.filter(t => t.status === 'completed').length

  return (
    <div className="space-y-6">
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
            <div className="font-bold text-sm text-amber-900">Tasks Service Unavailable</div>
            <p className="text-amber-800 leading-relaxed">
              Task management records could not be loaded right now. Please refresh or contact system administration.
            </p>
          </div>
        </div>
      )}

      {/* Header & Main Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading">Task Management</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Delegate operational duties (stock take, transfer out, maintenance) by branch or specific worker
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#D4AF37]" />
          Add Task
        </button>
      </div>

      {/* KPI Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Total Tasks</div>
            <div className="text-xl font-bold text-black">{totalCount}</div>
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Pending</div>
            <div className="text-xl font-bold text-[#856404]">{pendingCount}</div>
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]">
            <RefreshCw className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>In Progress</div>
            <div className="text-xl font-bold text-[#721C24]">{inProgressCount}</div>
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Completed</div>
            <div className="text-xl font-bold text-emerald-700">{completedCount}</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted-foreground)' }} />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search tasks by title, instructions, branch, or worker..."
              style={{ paddingLeft: '2.5rem' }}
            />
          </div>

          {/* Branch Filter */}
          <select
            value={filterBranch}
            onChange={e => setFilterBranch(e.target.value)}
            className="sm:w-56"
          >
            <option value="all">All Branches</option>
            {branches.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>

          {/* Worker Filter */}
          <select
            value={filterWorker}
            onChange={e => setFilterWorker(e.target.value)}
            className="sm:w-56"
          >
            <option value="all">All Assignments</option>
            <option value="branch_wide">Branch-Wide Only (All Staff)</option>
            {workers.map(w => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </div>

        {/* Status Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold mr-1" style={{ color: 'var(--muted-foreground)' }}>Status:</span>
          {(['all', 'pending', 'in_progress', 'completed'] as const).map(s => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                filterStatus === s
                  ? 'bg-[#721C24] text-white border border-[#D4AF37]/40 shadow-2xs'
                  : 'bg-white hover:bg-[#FAF9F9] border border-[var(--border)] text-[#524B4C]'
              }`}
            >
              {s === 'all' ? 'All' : s === 'in_progress' ? 'In Progress' : capitalize(s)}
            </button>
          ))}

          <span className="text-xs font-semibold ml-3 mr-1" style={{ color: 'var(--muted-foreground)' }}>Category:</span>
          {(['all', 'stock_take', 'transfer_out', 'restock', 'cleaning', 'maintenance'] as const).map(c => (
            <button
              key={c}
              onClick={() => setFilterCategory(c)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                filterCategory === c
                  ? 'bg-black text-[#D4AF37] border border-[#D4AF37]/60 shadow-2xs'
                  : 'bg-white hover:bg-[#FAF9F9] border border-[var(--border)] text-[#524B4C]'
              }`}
            >
              {c === 'all' ? 'All Categories' : CATEGORY_CONFIG[c as TaskCategory]?.label || capitalize(c)}
            </button>
          ))}
        </div>
      </div>

      {/* Task List Content */}
      {loading ? (
        <GridSkeleton count={6} />
      ) : filteredTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl glass"
          style={{ border: '1px solid var(--border)' }}>
          <CheckSquare className="w-12 h-12 mb-3" style={{ color: 'var(--muted-foreground)' }} />
          <p className="text-base font-semibold text-slate-800">No tasks found</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
            {tasks.length === 0
              ? 'Click "Add Task" above to delegate your first operational task.'
              : 'Try changing your search query or active filter settings.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTasks.map(task => {
            const cat = CATEGORY_CONFIG[task.category] || CATEGORY_CONFIG.general
            const CatIcon = cat.icon
            const isCompleted = task.status === 'completed'
            const isPending = task.status === 'pending'
            const isInProgress = task.status === 'in_progress'
            const isOverdue = task.due_date && new Date(task.due_date) < new Date() && !isCompleted

            return (
              <div
                key={task.id}
                className="glass rounded-2xl p-5 card-hover flex flex-col justify-between"
                style={{ border: '1px solid var(--border)' }}
              >
                <div>
                  {/* Top Badges & Actions */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-[11px] px-2 py-0.5 rounded-lg border font-semibold flex items-center gap-1 ${cat.color}`}>
                        <CatIcon className="w-3 h-3" />
                        {cat.label}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-lg border ${PRIORITY_BADGES[task.priority]}`}>
                        {capitalize(task.priority)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEdit(task)}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Edit Task"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteConfirmTask(task)}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete Task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title */}
                  <h3 className="font-bold text-sm text-black leading-snug">
                    {task.title}
                  </h3>

                  {/* Description / Instructions */}
                  {task.description && (
                    <p className="text-xs text-[#524B4C] mt-2 line-clamp-3 leading-relaxed">
                      {task.description}
                    </p>
                  )}

                  {/* Location & Assignee Metadata */}
                  <div className="space-y-2 mt-4 pt-3 text-xs" style={{ borderTop: '1px solid var(--border)' }}>
                    {/* Branch */}
                    <div className="flex items-center gap-2 text-black">
                      <MapPin className="w-3.5 h-3.5 text-[#721C24] flex-shrink-0" />
                      <span className="font-semibold truncate">{task.branch?.name || 'Assigned Branch'}</span>
                    </div>

                    {/* Assignee */}
                    <div className="flex items-center gap-2">
                      {task.assigned_worker ? (
                        <>
                          <div className="w-4 h-4 rounded-full bg-black border border-[#D4AF37]/60 text-white flex items-center justify-center text-[9px] font-bold flex-shrink-0">
                            {task.assigned_worker.name.charAt(0).toUpperCase()}
                          </div>
                          <span className="text-black font-medium truncate">
                            {task.assigned_worker.name}
                          </span>
                        </>
                      ) : (
                        <>
                          <Users className="w-3.5 h-3.5 text-[#856404] flex-shrink-0" />
                          <span className="text-[#856404] font-semibold bg-[#FEF9E7] px-2 py-0.5 rounded-md border border-[#F3D97D] text-[11px]">
                            Branch-Wide (All Staff)
                          </span>
                        </>
                      )}
                    </div>

                    {/* Due Date */}
                    {task.due_date && (
                      <div className={`flex items-center gap-2 ${isOverdue ? 'text-[#9f1239] font-semibold' : 'text-[#524B4C]'}`}>
                        <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>
                          Due: {formatDateTimeMYT(task.due_date)}
                          {isOverdue && ' (Overdue)'}
                        </span>
                      </div>
                    )}

                    {/* Completed note if done */}
                    {isCompleted && task.completed_at && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 mt-2">
                        <div className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Completed on {formatDateTimeMYT(task.completed_at)}
                        </div>
                        {task.notes && (
                          <div className="text-[#524B4C] mt-1 italic pl-5">
                            "{task.notes}"
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Status Controls */}
                <div className="mt-4 pt-3 flex items-center justify-between gap-2" style={{ borderTop: '1px solid var(--border)' }}>
                  <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${
                    isCompleted ? 'badge-green' : isInProgress ? 'badge-burgundy' : 'badge-gold'
                  }`}>
                    {isCompleted ? 'Completed' : isInProgress ? 'In Progress' : 'Pending'}
                  </span>

                  <div className="flex gap-1.5">
                    {isPending && (
                      <button
                        onClick={() => handleUpdateStatus(task, 'in_progress')}
                        disabled={actionLoading === task.id}
                        className="text-xs px-2.5 py-1 rounded-lg font-semibold bg-[#FDF2F4] hover:bg-[#721C24] hover:text-white text-[#721C24] border border-[#F5C2C7] transition-colors cursor-pointer"
                      >
                        Start
                      </button>
                    )}
                    {!isCompleted && (
                      <button
                        onClick={() => handleUpdateStatus(task, 'completed')}
                        disabled={actionLoading === task.id}
                        className="text-xs px-2.5 py-1 rounded-lg font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* CREATE / EDIT TASK MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div
            className="glass rounded-2xl max-w-lg w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            style={{ border: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shadow-xs"
                  style={{ background: 'linear-gradient(135deg, var(--primary-burgundy), #58151C)', color: 'var(--secondary-gold)', border: '1px solid rgba(212, 175, 55, 0.5)' }}
                >
                  <CheckSquare className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold font-heading">
                    {editingTask ? 'Edit Task' : 'Add New Task'}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Assign branch operations or individual worker duty
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="badge-red rounded-xl px-3 py-2 text-xs mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Task Title *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={e => setFormTitle(e.target.value)}
                  placeholder="e.g. Monthly Stock Take - Frozen Goods"
                  required
                />
              </div>

              {/* Category & Priority */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Category *
                  </label>
                  <select
                    value={formCategory}
                    onChange={e => setFormCategory(e.target.value as TaskCategory)}
                    className="w-full"
                  >
                    <option value="stock_take">Stock Take</option>
                    <option value="transfer_out">Transfer Out Item</option>
                    <option value="restock">Restock & Replenish</option>
                    <option value="cleaning">Cleaning & Sanitation</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="inspection">Inspection</option>
                    <option value="general">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                    Priority *
                  </label>
                  <select
                    value={formPriority}
                    onChange={e => setFormPriority(e.target.value as TaskPriority)}
                    className="w-full"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              {/* Branch Selection */}
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Target Workplace Branch *
                </label>
                <select
                  value={formBranchId}
                  onChange={e => {
                    setFormBranchId(e.target.value)
                    setFormAssignedTo('') // reset specific worker if branch changes
                  }}
                  className="w-full"
                  required
                >
                  <option value="">Select Branch</option>
                  {branches.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* ADVANCED OPTION: Specific Worker Toggle */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-black">Advanced Option</div>
                    <div className="text-[11px] text-[#524B4C]">
                      Assign to specific worker at this branch
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formSpecificWorker}
                      onChange={e => setFormSpecificWorker(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-[#E6E0E0] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D6CFD0] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#721C24]"></div>
                  </label>
                </div>

                {formSpecificWorker && (
                  <div className="pt-2 border-t border-[var(--border)] animate-in fade-in">
                    <label className="block text-xs font-semibold mb-1 text-black">
                      Select Worker ({branchFilteredWorkers.length} staff at this branch)
                    </label>
                    <select
                      value={formAssignedTo}
                      onChange={e => setFormAssignedTo(e.target.value)}
                      className="w-full bg-white"
                      required={formSpecificWorker}
                    >
                      <option value="">Choose worker...</option>
                      {branchFilteredWorkers.map(w => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.email})
                        </option>
                      ))}
                    </select>
                    {branchFilteredWorkers.length === 0 && (
                      <p className="text-[11px] text-[#856404] mt-1">
                        No workers are assigned to this branch yet.
                      </p>
                    )}
                  </div>
                )}

                {!formSpecificWorker && (
                  <div className="text-[11px] text-[#856404] bg-[#FEF9E7] p-2 rounded-lg flex items-center gap-1.5 border border-[#F3D97D]">
                    <Users className="w-3.5 h-3.5 text-[#856404] flex-shrink-0" />
                    <span>This task will be visible to <strong>all staff</strong> assigned to this branch.</span>
                  </div>
                )}
              </div>

              {/* Due Date & Time */}
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Due Date &amp; Time (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={formDueDate}
                  onChange={e => setFormDueDate(e.target.value)}
                  className="w-full text-xs"
                />
              </div>

              {/* Instructions / Description */}
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  Detailed Instructions &amp; Checkpoints
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={e => setFormDescription(e.target.value)}
                  placeholder="e.g. Please verify barcode serial numbers, record quantity counted, and confirm sealed carton seals before transfer."
                  className="w-full text-xs"
                />
              </div>

              {/* Buttons */}
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-medium bg-[#F5F2F2] hover:bg-[#E6E0E0] border border-[#D6CFD0] text-black transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="flex-1 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {formLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  {editingTask ? 'Save Changes' : 'Create & Assign Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!deleteConfirmTask}
        onClose={() => setDeleteConfirmTask(null)}
        onConfirm={() => {
          if (deleteConfirmTask) handleDeleteTask(deleteConfirmTask)
        }}
        title="Delete Task"
        description={`Are you sure you want to delete "${deleteConfirmTask?.title}"? Staff will no longer see this duty.`}
        variant="danger"
        confirmText="Delete Task"
        loading={!!actionLoading}
      />
    </div>
  )
}

