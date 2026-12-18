import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { ToastContext, type ToastType } from './useToast'

interface ToastItem {
  id: string
  message: string
  type: ToastType
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-3), { id, message, type }])
      window.setTimeout(() => {
        dismissToast(id)
      }, 4000)
    },
    [dismissToast],
  )

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const styleClasses =
            toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
              : toast.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                : 'border-indigo-500/40 bg-slate-900/95 text-slate-100'

          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur-md ${styleClasses}`}
            >
              <span className="min-w-0 flex-1 wrap-break-word">
                {toast.message}
              </span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-xs opacity-75 transition hover:opacity-100 focus-visible:outline-2 focus-visible:outline-indigo-400"
              >
                Dismiss
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
