import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Check, Columns3, Pencil, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { toCustomColumnKey } from '@/features/customers/customerColumns'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { toast } from 'sonner'
import type { TaxReportColumn, TaxReportFieldType } from '@/types/database'

const TAX_FIELD_TYPE_LABELS: Record<TaxReportFieldType, string> = {
  status_select: 'Droplist Trạng thái BCT (có màu)',
  text: 'Văn bản ngắn / Note',
  textarea: 'Ghi chú dài',
  select: 'Droplist riêng tự nhập',
  date: 'Ngày nộp / Ngày tháng',
  number: 'Số liệu'
}

interface TaxColumnsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  columns: TaxReportColumn[]
}

export function TaxColumnsDialog({ open, onOpenChange, columns }: TaxColumnsDialogProps) {
  const queryClient = useQueryClient()
  const [newLabel, setNewLabel] = useState('')
  const [newType, setNewType] = useState<TaxReportFieldType>('status_select')
  const [newOptionsText, setNewOptionsText] = useState('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editOptionsText, setEditOptionsText] = useState('')

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tax-report-columns'] })
  }

  const addMutation = useMutation({
    mutationFn: async () => {
      const label = newLabel.trim()
      if (!label) throw new Error('Vui lòng nhập tên cột')
      const maxOrder = columns.reduce((m, c) => Math.max(m, c.sort_order), 0)
      const parsedOptions =
        newType === 'select'
          ? newOptionsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : []
      if (newType === 'select' && parsedOptions.length === 0) {
        throw new Error('Droplist riêng cần ít nhất 1 giá trị (cách nhau bởi dấu phẩy)')
      }
      const { error } = await supabase.from('tax_report_columns').insert({
        column_key: toCustomColumnKey(label),
        label,
        field_type: newType,
        is_visible: true,
        sort_order: maxOrder + 1,
        options: parsedOptions
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã thêm cột theo dõi mới')
      setNewLabel('')
      setNewType('status_select')
      setNewOptionsText('')
      invalidate()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_visible }: { id: string; is_visible: boolean }) => {
      const { error } = await supabase
        .from('tax_report_columns')
        .update({ is_visible })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
    onError: (err: Error) => toast.error(err.message)
  })

  const updateMutation = useMutation({
    mutationFn: async (col: TaxReportColumn) => {
      const trimmed = editLabel.trim()
      if (!trimmed) throw new Error('Tên cột không được để trống')
      const payload: { label: string; options?: string[] } = { label: trimmed }
      if (col.field_type === 'select') {
        payload.options = editOptionsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      }
      const { error } = await supabase
        .from('tax_report_columns')
        .update(payload)
        .eq('id', col.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã cập nhật cột')
      setEditingId(null)
      invalidate()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const moveOrderMutation = useMutation({
    mutationFn: async ({ index, direction }: { index: number; direction: -1 | 1 }) => {
      const targetIndex = index + direction
      if (targetIndex < 0 || targetIndex >= columns.length) return
      const current = columns[index]
      const target = columns[targetIndex]
      const { error: e1 } = await supabase
        .from('tax_report_columns')
        .update({ sort_order: target.sort_order })
        .eq('id', current.id)
      if (e1) throw e1
      const { error: e2 } = await supabase
        .from('tax_report_columns')
        .update({ sort_order: current.sort_order })
        .eq('id', target.id)
      if (e2) throw e2
    },
    onSuccess: invalidate,
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tax_report_columns').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa cột theo dõi')
      invalidate()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Columns3 className="h-5 w-5 text-primary" />
            Quản lý Cột Tracking Thuế - BCTC
          </DialogTitle>
          <DialogDescription>
            Thêm cột mới (VD: BCT Q4, Q1/27, BCTC 2026, Quyết toán TNCN, Note...), đổi tên, ẩn/hiện hoặc sắp xếp lại thứ tự.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              addMutation.mutate()
            }}
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
          >
            <Label className="text-xs font-semibold text-slate-700">Thêm cột theo dõi mới</Label>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <Input
                placeholder="VD: BCT Q4, Q1/27, BCTC 2026, Ghi chú nộp..."
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="sm:col-span-6 bg-white"
              />
              <Select value={newType} onValueChange={(v) => setNewType(v as TaxReportFieldType)}>
                <SelectTrigger className="sm:col-span-4 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(TAX_FIELD_TYPE_LABELS) as TaxReportFieldType[]).map((ft) => (
                    <SelectItem key={ft} value={ft}>
                      {TAX_FIELD_TYPE_LABELS[ft]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="submit"
                size="sm"
                className="sm:col-span-2"
                disabled={addMutation.isPending || !newLabel.trim()}
              >
                <Plus className="h-4 w-4" />
                Thêm
              </Button>
            </div>
            {newType === 'select' && (
              <Input
                placeholder="Giá trị droplist riêng, cách nhau bởi dấu phẩy (VD: Theo tháng, Theo quý)"
                value={newOptionsText}
                onChange={(e) => setNewOptionsText(e.target.value)}
                className="bg-white text-xs"
              />
            )}
          </form>

          <div className="border rounded-lg divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {columns.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">Chưa có cột theo dõi nào.</div>
            ) : (
              columns.map((col, idx) => {
                const isEditing = editingId === col.id
                return (
                  <div key={col.id} className="px-3 py-2.5 flex items-center justify-between gap-2 text-sm">
                    {isEditing ? (
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2">
                          <Input
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            className="h-8 flex-1"
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-emerald-600"
                            onClick={() => updateMutation.mutate(col)}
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
                        {col.field_type === 'select' && (
                          <Input
                            value={editOptionsText}
                            onChange={(e) => setEditOptionsText(e.target.value)}
                            placeholder="Giá trị droplist, cách nhau bởi dấu phẩy..."
                            className="h-8 text-xs"
                          />
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-mono text-slate-400 w-5">{idx + 1}.</span>
                          <span
                            className={`font-medium truncate ${col.is_visible ? 'text-slate-900' : 'text-slate-400'}`}
                          >
                            {col.label}
                          </span>
                          <Badge variant="outline" className="text-[10px] font-normal">
                            {TAX_FIELD_TYPE_LABELS[col.field_type]}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            disabled={idx === 0 || moveOrderMutation.isPending}
                            onClick={() => moveOrderMutation.mutate({ index: idx, direction: -1 })}
                            title="Sang trái / Lên trên"
                          >
                            <ArrowUp className="h-3.5 w-3.5 text-slate-500" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            disabled={idx === columns.length - 1 || moveOrderMutation.isPending}
                            onClick={() => moveOrderMutation.mutate({ index: idx, direction: 1 })}
                            title="Sang phải / Xuống dưới"
                          >
                            <ArrowDown className="h-3.5 w-3.5 text-slate-500" />
                          </Button>
                          <Switch
                            checked={col.is_visible}
                            onCheckedChange={(checked) =>
                              toggleMutation.mutate({ id: col.id, is_visible: checked })
                            }
                            title="Hiện/Ẩn cột"
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => {
                              setEditingId(col.id)
                              setEditLabel(col.label)
                              setEditOptionsText(Array.isArray(col.options) ? col.options.join(', ') : '')
                            }}
                            title="Đổi tên cột"
                          >
                            <Pencil className="h-3.5 w-3.5 text-slate-600" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => deleteMutation.mutate(col.id)}
                            disabled={deleteMutation.isPending}
                            title="Xóa cột"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                )
              })
            )}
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
