import type { Metadata } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const plusJakartaSans = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-heading',
  weight: ['500', '600', '700'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'MySV – Workforce Operations Management',
  description: 'SME Workforce Operations Management System for managing part-time workers, interns, and shift-based employees.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakartaSans.variable}`} suppressHydrationWarning>
      <body className="antialiased bg-[var(--background)] text-[var(--black)] selection:bg-[#FDF2F4] selection:text-[#721C24]" suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}
