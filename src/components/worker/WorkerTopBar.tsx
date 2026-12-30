'use client'

import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { User } from '@/lib/types'
import {
  LogOut, LayoutDashboard, Calendar, FileText,
  CreditCard, Megaphone, UserCheck, CheckSquare, BarChart3
} from 'lucide-react'
import { MySVLogo } from '@/components/ui/MySVLogo'

const navItems = [
  { href: '/worker/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/worker/shifts', icon: Calendar, label: 'My Shifts' },
  { href: '/worker/tasks', icon: CheckSquare, label: 'Tasks' },
  { href: '/worker/sales', icon: BarChart3, label: 'Daily Settlement' },
  { href: '/worker/leave', icon: FileText, label: 'Leave' },
  { href: '/worker/payslips', icon: CreditCard, label: 'Payslips' },
  { href: '/worker/announcements', icon: Megaphone, label: 'Notices' },
]

export default function WorkerTopBar({ profile }: { profile: User }) {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <header className="sticky top-0 z-40 w-full bg-[#721C24] border-b border-black/20 shadow-md h-16">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Brand */}
        <Link href="/worker/dashboard" className="flex items-center gap-3 group">
          <MySVLogo className="w-9 h-9" bordered />
          <div>
            <span className="font-extrabold text-lg tracking-tight text-white block leading-none font-heading">
              MySV
            </span>
            <span className="text-[10px] text-[#D4AF37] font-semibold uppercase tracking-wider block mt-1">
              Worker Portal
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-1">
          {navItems.map(({ href, icon: Icon, label }) => {
            const active = pathname === href || (href !== '/worker/dashboard' && pathname.startsWith(href))
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-white/15 text-white border border-[#D4AF37]/70'
                    : 'text-white/80 hover:text-white hover:bg-white/10 border border-transparent'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#D4AF37]' : 'text-white/60'}`} />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>

        {/* User profile & Sign out */}
        <div className="flex items-center gap-3">
          <Link
            href="/worker/profile"
            className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-white/10 transition-colors"
          >
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-white">{profile.name}</div>
              <div className="text-[10px] text-[#D4AF37] font-semibold flex items-center justify-end gap-1">
                <UserCheck className="w-2.5 h-2.5 text-[#D4AF37]" /> Staff
              </div>
            </div>
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-[#4E1018] bg-[#D4AF37] shadow-xs">
              {profile.name.charAt(0).toUpperCase()}
            </div>
          </Link>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="w-8 h-8 rounded-xl flex items-center justify-center transition-colors bg-white/10 hover:bg-white/20 text-white border border-white/20"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  )
}
