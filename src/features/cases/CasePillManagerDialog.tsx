import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Tag, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import type { CasePillOption } from '@/types/database'

const CASE_COLOR_PRESETS = [
  { name: 'Xanh dương nhạt', bg: '#bae6fd', text: '#0369a1' },
  { name: 'Vàng', bg: '#fef08a', text: '#854d0e' },
  { name: 'Xanh ngọc nhạt', bg: '#ccfbf1', text: '#115e59' },
  { name: 'Tím xanh', bg: '#c7d2fe', text: '#3730a3' },
  { name: 'Cam đào', bg: '#fed7aa', text: '#9a3412' },
  { name: 'Tím đậm', bg: '#581c87', text: '#ffffff' },
  { name: 'Xanh đậm', bg: '#1d4ed8', text: '#ffffff' },
  { name: 'Đỏ đậm', bg: '#b91c1c', text: '#ffffff' },
  { name: 'Xanh lá nhạt', bg: '#bbf7d0', text: '#14532d' },
  { name: 'Xanh lá đậm', bg: '#166534', text: '#ffffff' },
  { name: 'Đỏ nhạt', bg: '#fca5a5', text: '#7f1d1d' },
  { name: 'Xám nhạt', bg: '#e2e8f0', text: '#334155' }
]

interface CasePillManagerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  tableName:
    | 'case_service_type_options'
    | 'case_filing_status_options'
    | 'case_payment_status_options'
  recordField: 'service_type_label' | 'filing_status' | 'payment_status'
  queryKey: string
  options: CasePillOption[]
}

export function CasePillManagerDialog({
  open,
  onOpenChange,
  title,
  description,
  tableName,
  recordField,
  queryKey,
  options
}: CasePillManagerDialogProps) {
  const queryClient = useQueryClient()
  const [newLabel, setNewLabel] = useState('')
  const [newColors, setNewColors] = useState(CASE_COLOR_PRESETS[0])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editColors, setEditColors] = useState(CASE_COLOR_PRESETS[0])

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: [queryKey] })
    queryClient.invalidateQueries({ queryKey: ['service-cases'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-cases'] })
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      const trimmed = newLabel.trim()
      if (!trimmed) throw new Error('Vui lòng nhập tên giá trị')
      const maxOrder = options.reduce((m, o) => Math.max(m, o.sort_order), 0)
      const { error } = await supabase.from(tableName).insert({
        label: trimmed,
        bg_color: newColors.bg,
        text_color: newColors.text,
        sort_order: maxOrder + 1,
        is_active: true
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã thêm giá trị mới')
      setNewLabel('')
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const updateMutation = useMutation({
    mutationFn: async (opt: CasePillOption) => {
      const trimmed = editLabel.trim()
      if (!trimmed) throw new Error('Tên không được để trống')
      const { error } = await supabase
        .from(tableName)
        .update({
          label: trimmed,
          bg_color: editColors.bg,
          text_color: editColors.text
        })
        .eq('id', opt.id)
      if (error) throw error

      if (opt.label !== trimmed) {
        const { error: syncErr } = await supabase
          .from('service_cases')
          .update({ [recordField]: trimmed })
          .eq(recordField, opt.label)
        if (syncErr) throw syncErr
      }
    },
    onSuccess: () => {
      toast.success('Đã cập nhật giá trị')
      setEditingId(null)
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from(tableName).update({ is_active }).eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidateAll,
    onError: (err: Error) => toast.error(err.message)
  })

  const moveOrderMutation = useMutation({
    mutationFn: async ({ index, direction }: { index: number; direction: -1 | 1 }) => {
      const targetIndex = index + direction
      if (targetIndex < 0 || targetIndex >= options.length) return
      const current = options[index]
      const target = options[targetIndex]
      const { error: e1 } = await supabase
        .from(tableName)
        .update({ sort_order: target.sort_order })
        .eq('id', current.id)
      if (e1) throw e1
      const { error: e2 } = await supabase
        .from(tableName)
        .update({ sort_order: current.sort_order })
        .eq('id', target.id)
      if (e2) throw e2
    },
    onSuccess: invalidateAll,
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(tableName).delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa giá trị')
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              createMutation.mutate()
            }}
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
          >
            <Label className="text-xs font-semibold text-slate-700">Thêm giá trị mới</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Nhập tên giá trị mới..."
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="flex-1 min-w-[180px] bg-white"
              />
              <div className="flex flex-wrap items-center gap-1">
                {CASE_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.bg}
                    type="button"
                    onClick={() => setNewColors(preset)}
                    className={`h-5 w-5 rounded-full border-2 transition-transform ${
                      newColors.bg === preset.bg ? 'border-slate-900 scale-110' : 'border-slate-300/70'
                    }`}
                    style={{ backgroundColor: preset.bg }}
                    title={preset.name}
                  />
                ))}
              </div>
              <Button type="submit" size="sm" disabled={createMutation.isPending || !newLabel.trim()}>
                <Plus className="h-4 w-4" />
                Thêm
              </Button>
            </div>
            {newLabel.trim() && (
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <span>Xem trước:</span>
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium"
                  style={{ backgroundColor: newColors.bg, color: newColors.text }}
                >
                  {newLabel.trim()}
                </span>
              </div>
            )}
          </form>

          <div className="border rounded-lg divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {options.map((opt, idx) => {
              const isEditing = editingId === opt.id
              return (
                <div key={opt.id} className="px-3 py-2 flex items-center justify-between gap-2 text-sm">
                  {isEditing ? (
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <Input
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        className="h-8 flex-1 min-w-[150px]"
                      />
                      <div className="flex flex-wrap items-center gap-1">
                        {CASE_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.bg}
                            type="button"
                            onClick={() => setEditColors(preset)}
                            className={`h-4 w-4 rounded-full border ${
                              editColors.bg === preset.bg ? 'border-slate-900 scale-110' : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: preset.bg }}
                          />
                        ))}
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-emerald-600"
                        onClick={() => updateMutation.mutate(opt)}
                        disabled={updateMutation.isPending}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-slate-500"
                        onClick={() => setEditingId(null)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          opt.is_active ? '' : 'opacity-45 line-through'
                        }`}
                        style={{ backgroundColor: opt.bg_color, color: opt.text_color }}
                      >
                        {opt.label}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={idx === 0 || moveOrderMutation.isPending}
                          onClick={() => moveOrderMutation.mutate({ index: idx, direction: -1 })}
                        >
                          <ArrowUp className="h-3.5 w-3.5 text-slate-500" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={idx === options.length - 1 || moveOrderMutation.isPending}
                          onClick={() => moveOrderMutation.mutate({ index: idx, direction: 1 })}
                        >
                          <ArrowDown className="h-3.5 w-3.5 text-slate-500" />
                        </Button>
                        <Switch
                          checked={opt.is_active}
                          onCheckedChange={(checked) =>
                            toggleMutation.mutate({ id: opt.id, is_active: checked })
                          }
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => {
                            setEditingId(opt.id)
                            setEditLabel(opt.label)
                            setEditColors({ name: 'Custom', bg: opt.bg_color, text: opt.text_color })
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-600" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => deleteMutation.mutate(opt.id)}
                          disabled={deleteMutation.isPending}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
