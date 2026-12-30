'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Menu, Clock } from 'lucide-react'
import { User } from '@/lib/types'
import SVSidebar from './SVSidebar'
import { MySVLogo } from '@/components/ui/MySVLogo'

export default function SVShell({
  profile,
  children,
}: {
  profile: User
  children: React.ReactNode
}) {
  const [desktopOpen, setDesktopOpen] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [nowLabel, setNowLabel] = useState('')

  useEffect(() => {
    const formatNow = () => {
      const now = new Date()
      setNowLabel(
        now.toLocaleString('en-MY', {
          timeZone: 'Asia/Kuala_Lumpur',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
      )
    }
    formatNow()
    const timer = setInterval(formatNow, 30000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--black)] flex flex-col">
      <SVSidebar
        profile={profile}
        desktopOpen={desktopOpen}
        onCloseDesktop={() => setDesktopOpen(false)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={`flex-1 flex flex-col min-h-screen justify-between min-w-0 transition-all duration-300 ease-in-out ${
          desktopOpen ? 'lg:pl-64' : 'lg:pl-0'
        }`}
      >
        {/* Top Utility & Burger Navigation Header */}
        <header className="sticky top-0 z-20 bg-[#F7F4EF]/95 backdrop-blur-sm border-b border-[var(--border)] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* Desktop Burger Navigation Button */}
            <button
              type="button"
              onClick={() => setDesktopOpen(prev => !prev)}
              aria-label="Toggle supervisor sidebar"
              title={desktopOpen ? 'Hide navigation menu' : 'Open navigation menu'}
              className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white border border-[var(--border)] text-[#721C24] hover:border-[#D4AF37] hover:bg-[#FDF2F4] shadow-2xs transition-all cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Mobile Burger Navigation Button */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white border border-[var(--border)] text-[#721C24] hover:border-[#D4AF37] hover:bg-[#FDF2F4] shadow-2xs transition-all cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Brand mark shown on mobile or when desktop sidebar is collapsed */}
            <Link
              href="/sv/dashboard"
              className={`items-center gap-2.5 ${desktopOpen ? 'flex lg:hidden' : 'flex'}`}
            >
              <MySVLogo className="w-8 h-8" />
              <div className="leading-none">
                <span className="font-heading font-bold text-base text-black block">MySV</span>
                <span className="text-[10px] text-[#721C24] font-semibold uppercase tracking-wider">Supervisor</span>
              </div>
            </Link>
          </div>

          {/* Right Date Pill + Welcome */}
          <div className="flex items-center gap-3">
            {nowLabel && (
              <div className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[var(--border)] text-xs font-medium text-[#524B4C] shadow-2xs">
                <Clock className="w-3.5 h-3.5 text-[#721C24]" />
                <span>{nowLabel}</span>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <span className="text-xs sm:text-sm font-medium text-[#524B4C] hidden xs:inline sm:inline">
                Welcome, <strong className="text-black font-semibold">{profile.name}</strong>
              </span>
              <Link
                href="/sv/profile"
                className="w-8 h-8 rounded-full bg-[#721C24] border border-[#D4AF37] text-[#D4AF37] flex items-center justify-center text-xs font-bold shadow-xs"
                title={profile.name}
              >
                {profile.name.charAt(0).toUpperCase()}
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          {children}
        </main>

        <footer className="w-full bg-[var(--white)] border-t border-[var(--border)] py-4 px-6 mt-12 text-xs text-[var(--muted-foreground)]">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <span>&copy; 2026 MySV Workforce Operations System &bull; All rights reserved</span>
            <span>System Status: Operational &bull; Kuala Lumpur (UTC+8)</span>
          </div>
        </footer>
      </div>
    </div>
  )
}

