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
import type { CksColumnFieldType, CksReconciliationColumn } from '@/types/database'

const CKS_FIELD_TYPE_LABELS: Record<CksColumnFieldType, string> = {
  text: 'Văn bản ngắn / Ghi chú',
  textarea: 'Ghi chú dài',
  currency: 'Số tiền (VNĐ)',
  number: 'Số',
  date: 'Ngày tháng',
  select: 'Droplist tùy chọn',
  service_select: 'Droplist Dịch vụ (có màu)',
  status_select: 'Droplist Trạng thái (có màu)'
}

const CREATABLE_TYPES: CksColumnFieldType[] = ['text', 'select', 'currency', 'number', 'date', 'textarea']

interface CksColumnsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  columns: CksReconciliationColumn[]
}

export function CksColumnsDialog({ open, onOpenChange, columns }: CksColumnsDialogProps) {
  const queryClient = useQueryClient()
  const [newLabel, setNewLabel] = useState('')
  const [newType, setNewType] = useState<CksColumnFieldType>('text')
  const [newOptionsText, setNewOptionsText] = useState('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editOptionsText, setEditOptionsText] = useState('')

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['cks-reconciliation-columns'] })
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
        throw new Error('Droplist tùy chọn cần ít nhất 1 giá trị')
      }
      const { error } = await supabase.from('cks_reconciliation_columns').insert({
        column_key: toCustomColumnKey(label),
        label,
        field_type: newType,
        is_system: false,
        is_visible: true,
        sort_order: maxOrder + 1,
        options: parsedOptions
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã thêm cột mới')
      setNewLabel('')
      setNewType('text')
      setNewOptionsText('')
      invalidate()
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_visible }: { id: string; is_visible: boolean }) => {
      const { error } = await supabase
        .from('cks_reconciliation_columns')
        .update({ is_visible })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
    onError: (err: Error) => toast.error(err.message)
  })

  const updateMutation = useMutation({
    mutationFn: async (col: CksReconciliationColumn) => {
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
        .from('cks_reconciliation_columns')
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
        .from('cks_reconciliation_columns')
        .update({ sort_order: target.sort_order })
        .eq('id', current.id)
      if (e1) throw e1
      const { error: e2 } = await supabase
        .from('cks_reconciliation_columns')
        .update({ sort_order: current.sort_order })
        .eq('id', target.id)
      if (e2) throw e2
    },
    onSuccess: invalidate,
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cks_reconciliation_columns').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa cột tùy chỉnh')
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
            Tùy chỉnh &amp; Thêm cột Đối soát CKS - HĐĐT
          </DialogTitle>
          <DialogDescription>
            Thêm cột mới (VD: Khách hàng, MST, Nhà cung cấp, Mã đơn, Số hóa đơn...), đổi tên, ẩn/hiện hoặc sắp xếp lại thứ tự.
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
            <Label className="text-xs font-semibold text-slate-700">Thêm cột tùy ý mới</Label>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <Input
                placeholder="VD: Khách hàng, MST, Mã đơn, Số hóa đơn..."
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="sm:col-span-6 bg-white"
              />
              <Select value={newType} onValueChange={(v) => setNewType(v as CksColumnFieldType)}>
                <SelectTrigger className="sm:col-span-4 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CREATABLE_TYPES.map((ft) => (
                    <SelectItem key={ft} value={ft}>
                      {CKS_FIELD_TYPE_LABELS[ft]}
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
                placeholder="Các giá trị droplist, cách nhau bởi dấu phẩy..."
                value={newOptionsText}
                onChange={(e) => setNewOptionsText(e.target.value)}
                className="bg-white text-xs"
              />
            )}
          </form>

          <div className="border rounded-lg divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {columns.map((col, idx) => {
              const isEditing = editingId === col.id
              return (
                <div key={col.id} className="px-3 py-2 flex items-center justify-between gap-2 text-sm">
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
                          className="h-8 text-xs"
                        />
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-mono text-slate-400 w-5">{idx + 1}.</span>
                        <span className={`font-medium truncate ${col.is_visible ? 'text-slate-900' : 'text-slate-400'}`}>
                          {col.label}
                        </span>
                        <Badge variant="outline" className="text-[10px] font-normal">
                          {CKS_FIELD_TYPE_LABELS[col.field_type]}
                        </Badge>
                      </div>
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
                          disabled={idx === columns.length - 1 || moveOrderMutation.isPending}
                          onClick={() => moveOrderMutation.mutate({ index: idx, direction: 1 })}
                        >
                          <ArrowDown className="h-3.5 w-3.5 text-slate-500" />
                        </Button>
                        <Switch
                          checked={col.is_visible}
                          onCheckedChange={(checked) =>
                            toggleMutation.mutate({ id: col.id, is_visible: checked })
                          }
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
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-600" />
                        </Button>
                        {!col.is_system && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => deleteMutation.mutate(col.id)}
                            disabled={deleteMutation.isPending}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        )}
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
