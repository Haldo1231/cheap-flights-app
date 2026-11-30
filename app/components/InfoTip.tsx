'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'

/** A short, plain sentence with a small "i" next to it; a tap on the "i" opens the details underneath (and closes them again).
 * The details are the exact facts the longer wording used to say, so nothing is lost, it is only folded away. A real button:
 * keyboard, Escape and screen readers work. Never put this inside a link (a button in a link would open the link). */
export default function InfoTip({
  children,
  info,
  label = 'More about this',
  className = '',
}: {
  /** What everyone sees. Can be empty: then only the "i" shows. */
  children?: ReactNode
  /** What the "i" opens. */
  info: ReactNode
  /** What a screen reader says for the "i". */
  label?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className={`text-xs text-slate ${className}`}>
      <p className="flex flex-wrap items-center gap-x-1">
        {children && <span>{children}</span>}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={label}
          title={label}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setOpen((o) => !o)
          }}
          className="-my-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
        >
          <span
            aria-hidden="true"
            className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border font-mono text-[11px] font-semibold leading-none transition-colors ${
              open ? 'border-ink bg-ink text-paper' : 'border-slate/60 text-slate hover:border-ink hover:text-ink'
            }`}
          >
            i
          </span>
        </button>
      </p>
      <div id={id} hidden={!open} className="mt-1 rounded-md border border-line bg-paper px-3 py-2 leading-relaxed text-slate">
        {info}
      </div>
    </div>
  )
}
