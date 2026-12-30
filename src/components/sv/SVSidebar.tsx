'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { User } from '@/lib/types'
import {
  LayoutDashboard,
  Calendar,
  ClipboardCheck,
  FileText,
  CreditCard,
  Megaphone,
  Users,
  MapPin,
  LogOut,
  X,
  UserCheck,
  CheckSquare,
  BarChart3,
} from 'lucide-react'
import { MySVLogo } from '@/components/ui/MySVLogo'

const navItems = [
  { href: '/sv/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/sv/workers', icon: Users, label: 'My Workers' },
  { href: '/sv/branches', icon: MapPin, label: 'Branches' },
  { href: '/sv/shifts', icon: Calendar, label: 'Shifts' },
  { href: '/sv/tasks', icon: CheckSquare, label: 'Tasks' },
  { href: '/sv/attendance', icon: ClipboardCheck, label: 'Attendance' },
  { href: '/sv/sales', icon: BarChart3, label: 'Sales & Settlement' },
  { href: '/sv/leave', icon: FileText, label: 'Leave Requests' },
  { href: '/sv/payslips', icon: CreditCard, label: 'Payslips' },
  { href: '/sv/announcements', icon: Megaphone, label: 'Announcements' },
]

interface SVSidebarProps {
  profile: User
  desktopOpen: boolean
  onCloseDesktop: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

export default function SVSidebar({
  profile,
  desktopOpen,
  onCloseDesktop,
  mobileOpen,
  onCloseMobile,
}: SVSidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const SidebarContent = ({
    onNavigate,
    onClose,
  }: {
    onNavigate?: () => void
    onClose: () => void
  }) => (
    <div className="flex flex-col h-full">
      {/* Brand Header + Collapse/Close [X] Button */}
      <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-2 flex-shrink-0">
        <Link
          href="/sv/dashboard"
          onClick={() => onNavigate?.()}
          className="flex items-center gap-3 min-w-0"
        >
          <MySVLogo className="w-9 h-9" bordered />
          <div className="min-w-0">
            <div className="font-heading font-bold text-base tracking-tight text-white leading-none">
              MySV
            </div>
            <div className="text-[10px] text-[#D4AF37] font-semibold uppercase tracking-wider mt-1 truncate">
              Supervisor Portal
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={onClose}
          title="Close sidebar"
          aria-label="Close sidebar"
          className="w-8 h-8 rounded-lg bg-white/12 hover:bg-white/25 text-white flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* User Profile Pill */}
      <div className="px-4 pt-4 pb-2 flex-shrink-0">
        <Link
          href="/sv/profile"
          onClick={() => onNavigate?.()}
          className="block p-2.5 rounded-xl bg-white/10 border border-white/15 hover:border-[#D4AF37]/70 transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 text-[#4E1018] bg-[#D4AF37] shadow-xs">
              {profile.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-white truncate">{profile.name}</div>
              <div className="text-[10px] text-[#D4AF37] font-semibold truncate flex items-center gap-1">
                <UserCheck className="w-2.5 h-2.5" /> Operations SV
              </div>
            </div>
          </div>
        </Link>
      </div>

      {/* Navigation Section */}
      <div className="px-4 pt-2 pb-1 flex-shrink-0">
        <span className="text-[10px] font-bold uppercase tracking-widest text-white/50 px-2">
          Supervisor Menu
        </span>
      </div>

      <nav className="flex-1 px-3 py-1 space-y-0.5 overflow-y-auto sidebar-scroll">
        {navItems.map(({ href, icon: Icon, label }) => {
          const active = pathname === href || (href !== '/sv/dashboard' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              onClick={() => onNavigate?.()}
              className={`flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium transition-all border ${
                active
                  ? 'bg-white/14 text-white font-semibold border-l-[3px] border-l-[#D4AF37] border-white/10 rounded-l-none'
                  : 'text-white/80 border-transparent border-l-[3px] hover:text-white hover:bg-white/8'
              }`}
            >
              <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-[#D4AF37]' : 'text-white/60'}`} />
              <span>{label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Sign out Footer */}
      <div className="p-3.5 border-t border-white/15 bg-black/20 flex-shrink-0">
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/10 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-[#D4AF37]" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* 1. Desktop Collapsible Fixed Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 left-0 z-30 bg-[#721C24] text-white border-r border-black/20 shadow-xl transition-transform duration-300 ease-in-out ${
          desktopOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarContent onClose={onCloseDesktop} />
      </aside>

      {/* 2. Mobile Slide-Out Drawer Navigation */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />

          <aside className="fixed inset-y-0 left-0 w-72 bg-[#721C24] text-white border-r border-black/20 flex flex-col z-50 shadow-2xl">
            <SidebarContent onNavigate={onCloseMobile} onClose={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  )
}
