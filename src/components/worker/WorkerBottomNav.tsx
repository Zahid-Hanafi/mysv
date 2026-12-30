'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Calendar, FileText, CreditCard, Megaphone, CheckSquare, BarChart3 } from 'lucide-react'

const navItems = [
  { href: '/worker/dashboard', icon: LayoutDashboard, label: 'Home' },
  { href: '/worker/shifts', icon: Calendar, label: 'Shifts' },
  { href: '/worker/tasks', icon: CheckSquare, label: 'Tasks' },
  { href: '/worker/sales', icon: BarChart3, label: 'Sales' },
  { href: '/worker/leave', icon: FileText, label: 'Leave' },
  { href: '/worker/payslips', icon: CreditCard, label: 'Payslips' },
  { href: '/worker/announcements', icon: Megaphone, label: 'Notices' },
]

export default function WorkerBottomNav() {
  const pathname = usePathname()

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[var(--border)] py-2 px-1.5 flex justify-around items-center z-40 shadow-lg">
      {navItems.map(({ href, icon: Icon, label }) => {
        const active =
          pathname === href ||
          pathname.startsWith(href + '/') ||
          (href === '/worker/shifts' && pathname.startsWith('/worker/schedule'))
        return (
          <Link
            key={href}
            href={href}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl min-w-0 flex-1 transition-colors ${
              active
                ? 'bg-[#FDF2F4] text-[#721C24] font-semibold border border-[#D4AF37]/50'
                : 'text-[#524B4C] hover:text-black'
            }`}
          >
            <Icon className={`w-4.5 h-4.5 ${active ? 'text-[#721C24]' : 'text-[#524B4C]'}`} />
            <span className="text-[9.5px] font-medium truncate">{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
