'use client'

import React from 'react'
import { AlertTriangle, Check, Info, Loader2, X } from 'lucide-react'

export interface ConfirmDialogProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description?: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'success' | 'warning' | 'primary'
  loading?: boolean
  children?: React.ReactNode
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'primary',
  loading = false,
  children,
}: ConfirmDialogProps) {
  if (!isOpen) return null

  const variantStyles = {
    danger: {
      icon: <AlertTriangle className="w-5 h-5 text-[#9f1239]" />,
      iconBg: '#fff1f2',
      iconBorder: '1px solid #fecdd3',
      confirmBtn: 'bg-[#9f1239] hover:bg-[#881337] text-white shadow-sm',
    },
    warning: {
      icon: <AlertTriangle className="w-5 h-5 text-[#856404]" />,
      iconBg: 'var(--secondary-gold-light)',
      iconBorder: '1px solid var(--secondary-gold-border)',
      confirmBtn: 'bg-[#D4AF37] hover:bg-[#B8941F] text-black font-bold shadow-sm',
    },
    success: {
      icon: <Check className="w-5 h-5 text-emerald-700" />,
      iconBg: '#ecfdf5',
      iconBorder: '1px solid #a7f3d0',
      confirmBtn: 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm',
    },
    primary: {
      icon: <Info className="w-5 h-5 text-[#721C24]" />,
      iconBg: 'var(--primary-burgundy-light)',
      iconBorder: '1px solid var(--primary-burgundy-border)',
      confirmBtn: 'bg-[#721C24] hover:bg-[#58151C] text-white shadow-sm',
    },
  }[variant]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className="rounded-2xl max-w-md w-full p-6 shadow-2xl relative bg-white"
        style={{ border: '1px solid var(--border)' }}
      >
        <button
          onClick={onClose}
          disabled={loading}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-neutral-500 hover:text-black hover:bg-[#F5F2F2] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 mb-4">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: variantStyles.iconBg, border: variantStyles.iconBorder }}
          >
            {variantStyles.icon}
          </div>
          <div className="flex-1 min-w-0 pr-6">
            <h3 className="font-bold text-base text-black">{title}</h3>
            {description && (
              <p className="text-xs text-[#524B4C] mt-0.5 leading-relaxed">{description}</p>
            )}
          </div>
        </div>

        {children && <div className="mb-5">{children}</div>}

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold text-black bg-[#F5F2F2] hover:bg-[#E6E0E0] border border-[#D6CFD0] transition-colors"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${variantStyles.confirmBtn} disabled:opacity-50`}
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
