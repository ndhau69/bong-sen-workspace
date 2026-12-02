import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface MultiSelectOption {
  value: string
  label: string
  count?: number
  badgeBg?: string
  badgeText?: string
  dotColor?: string
  muted?: boolean
}

interface MultiSelectFilterProps {
  values: string[]
  onChange: (next: string[]) => void
  allLabel: string
  pluralLabel: string
  options: MultiSelectOption[]
  totalCount?: number
  triggerClassName?: string
  menuClassName?: string
  align?: 'left' | 'right'
}

export function MultiSelectFilter({
  values,
  onChange,
  allLabel,
  pluralLabel,
  options,
  totalCount,
  triggerClassName,
  menuClassName,
  align = 'left'
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const labelMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const o of options) m.set(o.value, o.label)
    return m
  }, [options])

  const selectedSet = useMemo(() => new Set(values), [values])

  const triggerText = useMemo(() => {
    if (values.length === 0) return allLabel
    if (values.length === 1) return labelMap.get(values[0]) || values[0]
    return `${pluralLabel} (${values.length})`
  }, [values, allLabel, pluralLabel, labelMap])

  const tooltipText = useMemo(() => {
    if (values.length === 0) return allLabel
    return values.map((v) => labelMap.get(v) || v).join(', ')
  }, [values, allLabel, labelMap])

  const toggleValue = (val: string) => {
    if (selectedSet.has(val)) {
      onChange(values.filter((v) => v !== val))
    } else {
      onChange([...values, val])
    }
  }

  return (
    <div ref={containerRef} className="relative w-full sm:w-auto shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={tooltipText}
        className={cn(
          'flex h-7 w-full sm:w-auto items-center justify-between whitespace-nowrap gap-1.5 rounded-lg border border-input bg-white px-3 text-xs shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary/30',
          values.length > 0 && 'border-primary/50 text-slate-900 font-medium',
          triggerClassName
        )}
      >
        <span className="truncate max-w-[180px]">{triggerText}</span>
        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div
          className={cn(
            'absolute top-full mt-1 z-50 min-w-[220px] max-w-[300px] max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 text-slate-900 shadow-lg',
            align === 'right' ? 'right-0' : 'left-0',
            menuClassName
          )}
        >
          <button
            type="button"
            onClick={() => onChange([])}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-blue-50 text-left"
          >
            <span
              className={cn(
                'flex h-3.5 w-3.5 items-center justify-center rounded border shrink-0',
                values.length === 0
                  ? 'border-primary bg-primary text-white'
                  : 'border-slate-300 bg-white'
              )}
            >
              {values.length === 0 && <Check className="h-2.5 w-2.5" />}
            </span>
            <span className="font-medium truncate">{allLabel}</span>
            {typeof totalCount === 'number' && (
              <span className="ml-auto text-[10px] text-slate-400">{totalCount}</span>
            )}
          </button>

          {options.length > 0 && <div className="my-1 border-t border-slate-100" />}

          {options.map((opt) => {
            const checked = selectedSet.has(opt.value)
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleValue(opt.value)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-blue-50 text-left"
              >
                <span
                  className={cn(
                    'flex h-3.5 w-3.5 items-center justify-center rounded border shrink-0',
                    checked
                      ? 'border-primary bg-primary text-white'
                      : 'border-slate-300 bg-white'
                  )}
                >
                  {checked && <Check className="h-2.5 w-2.5" />}
                </span>
                {opt.badgeBg ? (
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium truncate"
                    style={{
                      backgroundColor: opt.badgeBg,
                      color: opt.badgeText || '#1e293b'
                    }}
                  >
                    {opt.label}
                  </span>
                ) : opt.dotColor ? (
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                    <span className="truncate">{opt.label}</span>
                  </span>
                ) : (
                  <span className={cn('truncate', opt.muted && 'text-slate-500')}>
                    {opt.label}
                  </span>
                )}
                {typeof opt.count === 'number' && (
                  <span className="ml-auto text-[10px] text-slate-400 pl-2 shrink-0">
                    {opt.count}
                  </span>
                )}
              </button>
            )
          })}

          {values.length > 0 && (
            <div className="mt-1 border-t border-slate-100 pt-1 flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11px] text-slate-500 hover:text-red-600 px-1.5 py-0.5"
              >
                Bỏ chọn hết
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[11px] font-medium text-primary hover:underline px-1.5 py-0.5"
              >
                Xong
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
