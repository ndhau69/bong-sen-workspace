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
import type { TaxReportColumn, TaxReportStatusOption } from '@/types/database'

const STATUS_COLOR_PRESETS = [
  { name: 'Xanh dương', bg: '#bae6fd', text: '#1e3a8a' },
  { name: 'Vàng', bg: '#fef08a', text: '#854d0e' },
  { name: 'Đỏ cam', bg: '#fca5a5', text: '#7f1d1d' },
  { name: 'Xanh lá', bg: '#bbf7d0', text: '#14532d' },
  { name: 'Xám nhạt', bg: '#e2e8f0', text: '#334155' },
  { name: 'Nâu đậm', bg: '#78350f', text: '#ffffff' },
  { name: 'Tím', bg: '#ddd6fe', text: '#4c1d95' },
  { name: 'Cam', bg: '#fed7aa', text: '#9a3412' },
  { name: 'Xanh ngọc', bg: '#99f6e4', text: '#134e4a' }
]

interface TaxStatusManagerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  statusOptions: TaxReportStatusOption[]
  statusColumns: TaxReportColumn[]
}

export function TaxStatusManagerDialog({
  open,
  onOpenChange,
  statusOptions,
  statusColumns
}: TaxStatusManagerDialogProps) {
  const queryClient = useQueryClient()
  const [newLabel, setNewLabel] = useState('')
  const [newColors, setNewColors] = useState(STATUS_COLOR_PRESETS[0])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editColors, setEditColors] = useState(STATUS_COLOR_PRESETS[0])

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tax-report-status-options'] })
    queryClient.invalidateQueries({ queryKey: ['customer-tax-tracking'] })
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      const trimmed = newLabel.trim()
      if (!trimmed) throw new Error('Vui lòng nhập tên trạng thái')
      const maxOrder = statusOptions.reduce((m, s) => Math.max(m, s.sort_order), 0)
      const { error } = await supabase.from('tax_report_status_options').insert({
        label: trimmed,
        bg_color: newColors.bg,
        text_color: newColors.text,
        sort_order: maxOrder + 1,
        is_active: true
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã thêm giá trị trạng thái mới')
      setNewLabel('')
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const updateMutation = useMutation({
    mutationFn: async (opt: TaxReportStatusOption) => {
      const trimmed = editLabel.trim()
      if (!trimmed) throw new Error('Tên trạng thái không được để trống')
      const { error } = await supabase
        .from('tax_report_status_options')
        .update({
          label: trimmed,
          bg_color: editColors.bg,
          text_color: editColors.text
        })
        .eq('id', opt.id)
      if (error) throw error

      // Nếu đổi tên nhãn, đồng bộ giá trị đang lưu trong bảng tracking
      if (opt.label !== trimmed && statusColumns.length > 0) {
        const { data: rows, error: fetchErr } = await supabase
          .from('customer_tax_tracking')
          .select('customer_id, values')
        if (fetchErr) throw fetchErr

        const statusKeys = new Set(statusColumns.map((c) => c.column_key))
        const updates = (rows || [])
          .filter((r) => {
            const vals = (r.values || {}) as Record<string, string | null>
            return Object.entries(vals).some(([k, v]) => statusKeys.has(k) && v === opt.label)
          })
          .map((r) => {
            const nextVals = { ...((r.values || {}) as Record<string, string | null>) }
            for (const k of statusKeys) {
              if (nextVals[k] === opt.label) nextVals[k] = trimmed
            }
            return { customer_id: r.customer_id, values: nextVals }
          })

        if (updates.length > 0) {
          const { error: upErr } = await supabase
            .from('customer_tax_tracking')
            .upsert(updates, { onConflict: 'customer_id' })
          if (upErr) throw upErr
        }
      }
    },
    onSuccess: () => {
      toast.success('Đã cập nhật trạng thái')
      setEditingId(null)
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from('tax_report_status_options')
        .update({ is_active })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidateAll,
    onError: (err: Error) => toast.error(err.message)
  })

  const moveOrderMutation = useMutation({
    mutationFn: async ({ index, direction }: { index: number; direction: -1 | 1 }) => {
      const targetIndex = index + direction
      if (targetIndex < 0 || targetIndex >= statusOptions.length) return
      const current = statusOptions[index]
      const target = statusOptions[targetIndex]
      const { error: e1 } = await supabase
        .from('tax_report_status_options')
        .update({ sort_order: target.sort_order })
        .eq('id', current.id)
      if (e1) throw e1
      const { error: e2 } = await supabase
        .from('tax_report_status_options')
        .update({ sort_order: current.sort_order })
        .eq('id', target.id)
      if (e2) throw e2
    },
    onSuccess: invalidateAll,
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tax_report_status_options').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa giá trị trạng thái')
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
            Tự Define Giá trị Droplist Báo cáo Thuế - BCTC
          </DialogTitle>
          <DialogDescription>
            Thêm, sửa tên, đổi màu thẻ trạng thái áp dụng cho các cột theo dõi BCT hàng quý và BCTC.
          </DialogDescription>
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
                placeholder="VD: Đã gia hạn, Bổ sung lần 1, Chờ ký số..."
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="flex-1 min-w-[200px] bg-white"
              />
              <div className="flex items-center gap-1">
                {STATUS_COLOR_PRESETS.map((preset) => {
                  const selected = newColors.bg === preset.bg
                  return (
                    <button
                      key={preset.bg}
                      type="button"
                      onClick={() => setNewColors(preset)}
                      className={`h-5 w-5 rounded-full border-2 transition-transform ${
                        selected ? 'border-slate-900 scale-110' : 'border-slate-300/70'
                      }`}
                      style={{ backgroundColor: preset.bg }}
                      title={preset.name}
                    />
                  )
                })}
              </div>
              <Button type="submit" size="sm" disabled={createMutation.isPending || !newLabel.trim()}>
                <Plus className="h-4 w-4" />
                Thêm giá trị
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
            {statusOptions.map((opt, idx) => {
              const isEditing = editingId === opt.id
              return (
                <div key={opt.id} className="px-3 py-2.5 flex items-center justify-between gap-2 text-sm">
                  {isEditing ? (
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <Input
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        className="h-8 flex-1 min-w-[160px]"
                      />
                      <div className="flex items-center gap-1">
                        {STATUS_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.bg}
                            type="button"
                            onClick={() => setEditColors(preset)}
                            className={`h-4 w-4 rounded-full border ${
                              editColors.bg === preset.bg ? 'border-slate-900 scale-110' : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: preset.bg }}
                            title={preset.name}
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
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            opt.is_active ? '' : 'opacity-45 line-through'
                          }`}
                          style={{ backgroundColor: opt.bg_color, color: opt.text_color }}
                        >
                          {opt.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={idx === 0 || moveOrderMutation.isPending}
                          onClick={() => moveOrderMutation.mutate({ index: idx, direction: -1 })}
                          title="Lên trên"
                        >
                          <ArrowUp className="h-3.5 w-3.5 text-slate-500" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={idx === statusOptions.length - 1 || moveOrderMutation.isPending}
                          onClick={() => moveOrderMutation.mutate({ index: idx, direction: 1 })}
                          title="Xuống dưới"
                        >
                          <ArrowDown className="h-3.5 w-3.5 text-slate-500" />
                        </Button>
                        <Switch
                          checked={opt.is_active}
                          onCheckedChange={(checked) =>
                            toggleMutation.mutate({ id: opt.id, is_active: checked })
                          }
                          title="Bật/Tắt trong droplist"
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => {
                            setEditingId(opt.id)
                            setEditLabel(opt.label)
                            setEditColors({
                              name: 'Custom',
                              bg: opt.bg_color,
                              text: opt.text_color
                            })
                          }}
                          title="Đổi tên & màu"
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-600" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => deleteMutation.mutate(opt.id)}
                          disabled={deleteMutation.isPending}
                          title="Xóa giá trị"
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
