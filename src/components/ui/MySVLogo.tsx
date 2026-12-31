import React, { useId } from 'react'

interface MySVLogoProps {
  className?: string
  bordered?: boolean
}

export function MySVLogo({ className = 'w-9 h-9', bordered = false }: MySVLogoProps) {
  const uid = useId().replace(/:/g, '')
  const bgId = `mysv-logo-bg-${uid}`
  const goldId = `mysv-logo-gold-${uid}`

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={`${className} flex-shrink-0 ${bordered ? 'rounded-xl ring-1 ring-[#D4AF37]/60 shadow-md' : 'rounded-xl shadow-md'}`}
      aria-label="MySV Logo"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8A2430" />
          <stop offset="1" stopColor="#4E1018" />
        </linearGradient>
        <linearGradient id={goldId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F5DC8B" />
          <stop offset="0.5" stopColor="#D4AF37" />
          <stop offset="1" stopColor="#B8901D" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${bgId})`} />
      <path
        d="M32 9 L51 16 V31 C51 43 43 51 32 56 C21 51 13 43 13 31 V16 Z"
        fill="none"
        stroke={`url(#${goldId})`}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M22 41 V25 L32 35 L42 25 V41"
        fill="none"
        stroke={`url(#${goldId})`}
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
