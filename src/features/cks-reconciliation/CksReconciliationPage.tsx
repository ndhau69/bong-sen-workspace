import { useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Columns3,
  Download,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Wallet
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { formatDate, formatCurrency } from '@/lib/formatters'
import { CksPillManagerDialog } from './CksPillManagerDialog'
import { CksColumnsDialog } from './CksColumnsDialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { toast } from 'sonner'
import type {
  CksPillOption,
  CksReconciliationColumn,
  CksReconciliationRecord
} from '@/types/database'

const EMPTY_SELECT = '__EMPTY__'

const SYSTEM_CKS_KEYS = new Set([
  'billing_month',
  'service_name',
  'status',
  'amount',
  'payment_date',
  'notes'
])

function getRecordValue(rec: CksReconciliationRecord, key: string): string {
  switch (key) {
    case 'billing_month':
      return rec.billing_month || ''
    case 'service_name':
      return rec.service_name || ''
    case 'status':
      return rec.status || ''
    case 'amount':
      return String(rec.amount ?? 0)
    case 'payment_date':
      return rec.payment_date || ''
    case 'notes':
      return rec.notes || ''
    default:
      return rec.custom_fields?.[key] || ''
  }
}

function InlineTextCell({
  value,
  type = 'text',
  placeholder,
  onSave
}: {
  value: string
  type?: 'text' | 'number'
  placeholder?: string
  onSave: (nextValue: string) => void
}) {
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const commit = () => {
    const trimmed = draft.trim()
    if (trimmed !== value.trim()) {
      onSave(trimmed)
    }
  }

  return (
    <input
      type={type}
      value={draft}
      placeholder={placeholder || 'Nhập...'}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') {
          setDraft(value)
          e.currentTarget.blur()
        }
      }}
      className="h-[22px] w-full min-w-[72px] rounded border border-transparent bg-transparent px-1.5 text-[9px] text-slate-800 placeholder:italic placeholder:text-slate-300 hover:border-slate-200 focus:border-primary focus:bg-white focus:outline-none"
    />
  )
}

function InlineCurrencyCell({
  amount,
  onSave
}: {
  amount: number
  onSave: (nextAmount: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(amount || ''))

  useEffect(() => {
    setDraft(amount ? String(amount) : '')
  }, [amount])

  const commit = () => {
    setEditing(false)
    const parsed = Number(draft.replace(/[^\d.-]/g, '')) || 0
    if (parsed !== amount) {
      onSave(parsed)
    }
  }

  if (editing) {
    return (
      <input
        type="number"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'Escape') {
            setDraft(amount ? String(amount) : '')
            setEditing(false)
          }
        }}
        className="h-[22px] w-28 rounded border border-primary bg-white px-1.5 text-right font-mono text-[9px] text-slate-900 focus:outline-none"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="h-[22px] w-full min-w-[100px] rounded border border-transparent px-1.5 text-right font-mono text-[9px] font-medium text-slate-900 hover:border-slate-200 hover:bg-white"
    >
      {amount ? formatCurrency(amount) : <span className="text-slate-300 italic">0 đ</span>}
    </button>
  )
}

function InlineDateCell({
  value,
  onSave
}: {
  value: string
  onSave: (nextDate: string | null) => void
}) {
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <input
        type="date"
        autoFocus
        value={value}
        onChange={(e) => {
          onSave(e.target.value || null)
          setEditing(false)
        }}
        onBlur={() => setEditing(false)}
        className="h-[22px] w-28 rounded border border-primary bg-white px-1 text-[9px] text-slate-900 focus:outline-none"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="h-[22px] w-full min-w-[92px] rounded border border-transparent px-1.5 text-left font-mono text-[9px] text-slate-700 hover:border-slate-200 hover:bg-white"
    >
      {value ? formatDate(value) : <span className="text-slate-300 italic">dd/mm/yyyy</span>}
    </button>
  )
}

export function CksReconciliationPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [monthFilter, setMonthFilter] = useState('all')
  const [serviceFilter, setServiceFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [columnsDialogOpen, setColumnsDialogOpen] = useState(false)
  const [serviceDialogOpen, setServiceDialogOpen] = useState(false)
  const [statusDialogOpen, setStatusDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CksReconciliationRecord | null>(null)

  const { data: records = [], isLoading } = useQuery({
    queryKey: ['cks-reconciliation-records'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cks_reconciliation_records')
        .select('*')
        .order('row_order', { ascending: true })
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data || []) as CksReconciliationRecord[]
    }
  })

  const { data: columns = [] } = useQuery({
    queryKey: ['cks-reconciliation-columns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cks_reconciliation_columns')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return (data || []).map((c) => ({
        ...c,
        options: Array.isArray(c.options) ? c.options : []
      })) as CksReconciliationColumn[]
    }
  })

  const { data: serviceOptions = [] } = useQuery({
    queryKey: ['cks-service-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cks_service_options')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as CksPillOption[]
    }
  })

  const { data: statusOptions = [] } = useQuery({
    queryKey: ['cks-status-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cks_status_options')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as CksPillOption[]
    }
  })

  const visibleColumns = useMemo(() => columns.filter((c) => c.is_visible), [columns])
  const activeServices = useMemo(() => serviceOptions.filter((s) => s.is_active), [serviceOptions])
  const activeStatuses = useMemo(() => statusOptions.filter((s) => s.is_active), [statusOptions])

  const serviceStyleMap = useMemo(() => {
    const m = new Map<string, { bg: string; text: string }>()
    for (const s of serviceOptions) m.set(s.label, { bg: s.bg_color, text: s.text_color })
    return m
  }, [serviceOptions])

  const statusStyleMap = useMemo(() => {
    const m = new Map<string, { bg: string; text: string }>()
    for (const s of statusOptions) m.set(s.label, { bg: s.bg_color, text: s.text_color })
    return m
  }, [statusOptions])

  const distinctMonths = useMemo(() => {
    const s = new Set<string>()
    for (const r of records) {
      if (r.billing_month) s.add(r.billing_month)
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
  }, [records])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (monthFilter !== 'all' && (r.billing_month || '') !== monthFilter) return false
      if (serviceFilter !== 'all' && (r.service_name || '') !== serviceFilter) return false
      if (statusFilter !== 'all' && (r.status || '') !== statusFilter) return false
      if (!q) return true
      const customMatch = Object.values(r.custom_fields || {}).some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
      return (
        (r.billing_month || '').toLowerCase().includes(q) ||
        (r.service_name || '').toLowerCase().includes(q) ||
        (r.status || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q) ||
        customMatch
      )
    })
  }, [records, monthFilter, serviceFilter, statusFilter, search])

  const summary = useMemo(() => {
    let totalAmount = 0
    let paidAmount = 0
    let paidCount = 0
    for (const r of filtered) {
      const amt = Number(r.amount) || 0
      totalAmount += amt
      if ((r.status || '').toLowerCase().includes('đã thanh toán')) {
        paidAmount += amt
        paidCount += 1
      }
    }
    return {
      totalCount: filtered.length,
      totalAmount,
      paidAmount,
      paidCount,
      unpaidAmount: totalAmount - paidAmount
    }
  }, [filtered])

  const addRowMutation = useMutation({
    mutationFn: async () => {
      const currentMonth = String(new Date().getMonth() + 1)
      const { error } = await supabase.from('cks_reconciliation_records').insert({
        billing_month: monthFilter !== 'all' ? monthFilter : currentMonth,
        service_name: activeServices[0]?.label || null,
        status: activeStatuses[1]?.label || activeStatuses[0]?.label || null,
        amount: 0,
        payment_date: null,
        notes: null,
        created_by: profile?.id || null
      })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cks-reconciliation-records'] })
      toast.success('Đã thêm dòng đối soát mới')
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const updateCellMutation = useMutation({
    mutationFn: async ({
      record,
      columnKey,
      value
    }: {
      record: CksReconciliationRecord
      columnKey: string
      value: string | number | null
    }) => {
      if (SYSTEM_CKS_KEYS.has(columnKey)) {
        const { error } = await supabase
          .from('cks_reconciliation_records')
          .update({ [columnKey]: value })
          .eq('id', record.id)
        if (error) throw error
      } else {
        const nextCustom = { ...(record.custom_fields || {}) }
        if (value === null || value === '') {
          delete nextCustom[columnKey]
        } else {
          nextCustom[columnKey] = String(value)
        }
        const { error } = await supabase
          .from('cks_reconciliation_records')
          .update({ custom_fields: nextCustom })
          .eq('id', record.id)
        if (error) throw error
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cks-reconciliation-records'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cks_reconciliation_records').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa dòng đối soát')
      queryClient.invalidateQueries({ queryKey: ['cks-reconciliation-records'] })
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const exportToExcel = () => {
    const rows = filtered.map((r) => {
      const obj: Record<string, string | number> = {}
      for (const col of visibleColumns) {
        if (col.column_key === 'amount') {
          obj[col.label] = Number(r.amount) || 0
        } else if (col.column_key === 'payment_date' || col.field_type === 'date') {
          const raw = getRecordValue(r, col.column_key)
          obj[col.label] = raw ? formatDate(raw) : ''
        } else {
          obj[col.label] = getRecordValue(r, col.column_key)
        }
      }
      return obj
    })
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'CKS_HDDT')
    XLSX.writeFile(wb, 'Doi_Soat_CKS_HDDT_BongSen.xlsx')
    toast.success(`Đã xuất ${rows.length} dòng đối soát ra Excel`)
  }

  return (
    <div className="flex flex-col gap-2 lg:h-[calc(100vh-6.5rem)] lg:overflow-hidden">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-primary" />
            Đối soát CKS - HĐĐT
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi thanh toán &amp; đối soát Chữ ký số (CKS) và Hóa đơn điện tử (HĐĐT) theo tháng, tùy biến cột &amp; thẻ droplist.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            className="whitespace-nowrap"
            onClick={() => addRowMutation.mutate()}
            disabled={addRowMutation.isPending}
          >
            <Plus className="h-4 w-4" />
            Thêm dòng
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap"
            onClick={() => setColumnsDialogOpen(true)}
          >
            <Columns3 className="h-4 w-4" />
            Thêm / Sửa cột ({visibleColumns.length})
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap"
            onClick={exportToExcel}
          >
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* KPI tổng hợp đối soát */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2">
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Tổng số khoản đối soát</div>
              <div className="text-base font-bold text-slate-900">{summary.totalCount}</div>
            </div>
            <ReceiptText className="h-5 w-5 text-blue-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Tổng tiền Thanh toán</div>
              <div className="text-base font-bold text-slate-900">{formatCurrency(summary.totalAmount)}</div>
            </div>
            <Wallet className="h-5 w-5 text-indigo-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Đã thanh toán ({summary.paidCount} khoản)</div>
              <div className="text-base font-bold text-emerald-700">{formatCurrency(summary.paidAmount)}</div>
              {summary.unpaidAmount > 0 && (
                <div className="text-[10px] text-amber-600">
                  Còn lại: {formatCurrency(summary.unpaidAmount)}
                </div>
              )}
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-500/70" />
          </CardContent>
        </Card>
      </div>

      {/* Bộ lọc */}
      <Card className="shrink-0">
        <CardContent className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Tìm tháng, dịch vụ, trạng thái, ghi chú..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={monthFilter} onValueChange={setMonthFilter}>
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[120px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Tháng" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả tháng</SelectItem>
              {distinctMonths.map((m) => (
                <SelectItem key={m} value={m}>
                  Tháng {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={serviceFilter} onValueChange={setServiceFilter}>
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[135px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Dịch vụ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả dịch vụ</SelectItem>
              {activeServices.map((s) => (
                <SelectItem key={s.id} value={s.label}>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: s.bg_color, color: s.text_color }}
                  >
                    {s.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[140px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              {activeStatuses.map((s) => (
                <SelectItem key={s.id} value={s.label}>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: s.bg_color, color: s.text_color }}
                  >
                    {s.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Bảng Đối soát kiểu đồng bộ hệ thống */}
      <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-semibold">
            Bảng Đối soát CKS_HĐĐT ({filtered.length} dòng)
          </CardTitle>
          <span className="text-[11px] text-slate-400">Chỉnh trực tiếp trên từng ô — tự động lưu ngay</span>
        </CardHeader>
        <CardContent className="p-0 max-h-[70vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
          <table className="w-full text-left border-separate border-spacing-0">
            <thead className="text-xs text-slate-600 uppercase">
              <tr>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 w-10 text-center font-semibold">#</th>
                {visibleColumns.map((col) => (
                  <th
                    key={col.id}
                    className={`sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold ${
                      col.field_type === 'currency' ? 'text-right' : ''
                    }`}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <span>{col.label}</span>
                      {(col.field_type === 'service_select' || col.field_type === 'status_select') && (
                        <button
                          type="button"
                          onClick={() =>
                            col.field_type === 'service_select'
                              ? setServiceDialogOpen(true)
                              : setStatusDialogOpen(true)
                          }
                          className="text-slate-400 hover:text-primary"
                          title={`Define ${col.label}`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 w-12 text-right whitespace-nowrap font-semibold">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="text-[9px] leading-tight [&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + 2}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Đang tải dữ liệu đối soát...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + 2}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Chưa có dòng đối soát nào. Bấm "+ Thêm dòng" để tạo mới.
                  </td>
                </tr>
              ) : (
                filtered.map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-2 py-0.5 text-center font-mono text-[9px] text-slate-400">
                      {idx + 1}
                    </td>
                    {visibleColumns.map((col) => {
                      const rawVal = getRecordValue(rec, col.column_key)

                      if (col.field_type === 'service_select' || col.field_type === 'status_select') {
                        const isService = col.field_type === 'service_select'
                        const optionList = isService ? activeServices : activeStatuses
                        const styleMap = isService ? serviceStyleMap : statusStyleMap
                        const style = rawVal ? styleMap.get(rawVal) : undefined
                        const hasOption = !rawVal || optionList.some((o) => o.label === rawVal)

                        return (
                          <td
                            key={col.id}
                            className="px-1.5 py-0.5 whitespace-nowrap"
                          >
                            <Select
                              value={rawVal || EMPTY_SELECT}
                              onValueChange={(v) =>
                                updateCellMutation.mutate({
                                  record: rec,
                                  columnKey: col.column_key,
                                  value: v === EMPTY_SELECT ? null : v
                                })
                              }
                            >
                              <SelectTrigger className="h-[22px] min-w-[125px] border-slate-200 bg-white px-1.5 py-0 text-[9px] [&_svg]:h-3 [&_svg]:w-3">
                                <SelectValue>
                                  {rawVal ? (
                                    <span
                                      className="inline-flex items-center px-1.5 py-0 rounded-full text-[9px] leading-[15px] font-medium"
                                      style={{
                                        backgroundColor: style?.bg || '#e2e8f0',
                                        color: style?.text || '#334155'
                                      }}
                                    >
                                      {rawVal}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">— Chọn —</span>
                                  )}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={EMPTY_SELECT}>— Trống —</SelectItem>
                                {optionList.map((opt) => (
                                  <SelectItem key={opt.id} value={opt.label}>
                                    <span
                                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                                      style={{
                                        backgroundColor: opt.bg_color,
                                        color: opt.text_color
                                      }}
                                    >
                                      {opt.label}
                                    </span>
                                  </SelectItem>
                                ))}
                                {!hasOption && rawVal && <SelectItem value={rawVal}>{rawVal}</SelectItem>}
                              </SelectContent>
                            </Select>
                          </td>
                        )
                      }

                      if (col.field_type === 'select') {
                        return (
                          <td
                            key={col.id}
                            className="px-1.5 py-0.5 whitespace-nowrap"
                          >
                            <Select
                              value={rawVal || EMPTY_SELECT}
                              onValueChange={(v) =>
                                updateCellMutation.mutate({
                                  record: rec,
                                  columnKey: col.column_key,
                                  value: v === EMPTY_SELECT ? null : v
                                })
                              }
                            >
                              <SelectTrigger className="h-[22px] min-w-[110px] px-1.5 py-0 text-[9px] bg-white [&_svg]:h-3 [&_svg]:w-3">
                                <SelectValue placeholder="— Chọn —" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={EMPTY_SELECT}>— Trống —</SelectItem>
                                {col.options.map((opt) => (
                                  <SelectItem key={opt} value={opt}>
                                    {opt}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                        )
                      }

                      if (col.field_type === 'currency') {
                        return (
                          <td
                            key={col.id}
                            className="px-1.5 py-0.5 whitespace-nowrap"
                          >
                            <InlineCurrencyCell
                              amount={Number(rawVal) || 0}
                              onSave={(nextAmount) =>
                                updateCellMutation.mutate({
                                  record: rec,
                                  columnKey: col.column_key,
                                  value: col.column_key === 'amount' ? nextAmount : String(nextAmount)
                                })
                              }
                            />
                          </td>
                        )
                      }

                      if (col.field_type === 'date') {
                        return (
                          <td
                            key={col.id}
                            className="px-1.5 py-0.5 whitespace-nowrap"
                          >
                            <InlineDateCell
                              value={rawVal}
                              onSave={(nextDate) =>
                                updateCellMutation.mutate({
                                  record: rec,
                                  columnKey: col.column_key,
                                  value: nextDate
                                })
                              }
                            />
                          </td>
                        )
                      }

                      return (
                        <td key={col.id} className="px-1.5 py-0.5">
                          <InlineTextCell
                            value={rawVal}
                            type={col.field_type === 'number' ? 'number' : 'text'}
                            placeholder={col.column_key === 'notes' ? 'Ghi chú' : col.label}
                            onSave={(nextVal) =>
                              updateCellMutation.mutate({
                                record: rec,
                                columnKey: col.column_key,
                                value: nextVal || null
                              })
                            }
                          />
                        </td>
                      )
                    })}
                    <td className="px-2 py-0.5 text-center">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-5 w-5"
                        title="Xóa dòng"
                        onClick={() => setDeleteTarget(rec)}
                      >
                        <Trash2 className="h-3 w-3 text-red-500" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
        <div className="shrink-0 border-t border-slate-100 px-3 py-2 flex items-center justify-between bg-slate-50/50">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => addRowMutation.mutate()}
            disabled={addRowMutation.isPending}
            className="h-7 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm dòng đối soát mới
          </Button>
          <div className="text-xs font-semibold text-slate-700">
            Tổng cộng ({summary.totalCount} dòng):{' '}
            <span className="font-mono text-primary">{formatCurrency(summary.totalAmount)}</span>
          </div>
        </div>
      </Card>

      <CksColumnsDialog
        open={columnsDialogOpen}
        onOpenChange={setColumnsDialogOpen}
        columns={columns}
      />

      <CksPillManagerDialog
        open={serviceDialogOpen}
        onOpenChange={setServiceDialogOpen}
        title="Define Danh sách Dịch vụ CKS - HĐĐT"
        description="Thêm, sửa tên, đổi màu thẻ dịch vụ cho droplist cột Dịch vụ."
        tableName="cks_service_options"
        recordField="service_name"
        queryKey="cks-service-options"
        options={serviceOptions}
      />

      <CksPillManagerDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        title="Define Trạng thái Đối soát"
        description="Thêm, sửa tên, đổi màu thẻ trạng thái cho droplist cột Trạng thái."
        tableName="cks_status_options"
        recordField="status"
        queryKey="cks-status-options"
        options={statusOptions}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Xác nhận xóa dòng đối soát"
        description={`Bạn có chắc muốn xóa dòng "${deleteTarget?.service_name || 'Chưa chọn dịch vụ'}" (Tháng ${deleteTarget?.billing_month || '—'})?`}
        confirmText="Xóa dòng"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  )
}
