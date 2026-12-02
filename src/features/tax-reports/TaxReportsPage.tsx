import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  FileCheck2,
  Pencil,
  Search,
  Tag,
  Trash2
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { sortBySheetNo } from '@/features/customers/customerColumns'
import { TaxColumnsDialog } from './TaxColumnsDialog'
import { TaxStatusManagerDialog } from './TaxStatusManagerDialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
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
  Customer,
  CustomerPicOption,
  CustomerTaxTracking,
  TaxReportColumn,
  TaxReportStatusOption
} from '@/types/database'

const EMPTY_SELECT = '__EMPTY__'
const UNFILLED_FILTER = '__UNFILLED__'
const DEFAULT_UNSUBMITTED_STATUS = 'Chưa nộp'
const DEFAULT_STATUS_COLUMN_KEYS = new Set(['bct_q3_26', 'bct_q4_26', 'bctc_2026'])

function isDefaultUnsubmittedColumn(col: TaxReportColumn): boolean {
  if (DEFAULT_STATUS_COLUMN_KEYS.has(col.column_key)) return true
  if (col.field_type !== 'status_select') return false
  return /\b(q3|q4|bctc)\b/i.test(col.label)
}

function InlineTextCell({
  value,
  type = 'text',
  placeholder,
  onSave
}: {
  value: string
  type?: 'text' | 'textarea' | 'date' | 'number'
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
      type={type === 'date' ? 'date' : type === 'number' ? 'number' : 'text'}
      value={draft}
      placeholder={placeholder || 'Nhập...'}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          setDraft(value)
          e.currentTarget.blur()
        }
      }}
      className="h-[22px] w-full min-w-[110px] rounded border border-transparent bg-transparent px-1.5 text-[9px] text-slate-800 placeholder:text-slate-300 hover:border-slate-200 focus:border-primary focus:bg-white focus:outline-none"
    />
  )
}

export function TaxReportsPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [picFilter, setPicFilter] = useState<string>('all')
  const [summaryColumnKey, setSummaryColumnKey] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [pageSize, setPageSize] = useState<number>(25)
  const [page, setPage] = useState(1)

  const [columnsDialogOpen, setColumnsDialogOpen] = useState(false)
  const [statusDialogOpen, setStatusDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null)

  // Tự động lấy danh sách KH đang hoạt động từ Menu Khách hàng
  const { data: activeCustomers = [], isLoading: loadingCustomers } = useQuery({
    queryKey: ['tax-reports-active-customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .is('deleted_at', null)
        .eq('operating_status', 'Đang hoạt động')
      if (error) throw error
      return ((data || []) as Customer[]).sort(sortBySheetNo)
    }
  })

  const { data: picOptions = [] } = useQuery({
    queryKey: ['customer-pic-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_pic_options')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as CustomerPicOption[]
    }
  })

  const { data: taxColumns = [] } = useQuery({
    queryKey: ['tax-report-columns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tax_report_columns')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return (data || []).map((c) => ({
        ...c,
        options: Array.isArray(c.options) ? c.options : []
      })) as TaxReportColumn[]
    }
  })

  const { data: statusOptions = [] } = useQuery({
    queryKey: ['tax-report-status-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tax_report_status_options')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as TaxReportStatusOption[]
    }
  })

  const { data: trackingRows = [] } = useQuery({
    queryKey: ['customer-tax-tracking'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_tax_tracking')
        .select('*')
      if (error) throw error
      return data as CustomerTaxTracking[]
    }
  })

  const visibleColumns = useMemo(
    () => taxColumns.filter((c) => c.is_visible),
    [taxColumns]
  )

  const statusColumns = useMemo(
    () => taxColumns.filter((c) => c.field_type === 'status_select'),
    [taxColumns]
  )

  const activeStatuses = useMemo(
    () => statusOptions.filter((s) => s.is_active),
    [statusOptions]
  )

  const statusStyleMap = useMemo(() => {
    const m = new Map<string, { bg: string; text: string }>()
    for (const s of statusOptions) {
      m.set(s.label, { bg: s.bg_color, text: s.text_color })
    }
    return m
  }, [statusOptions])

  const picColorMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of picOptions) {
      m.set(p.name, p.color || '#2563eb')
    }
    return m
  }, [picOptions])

  const trackingMap = useMemo(() => {
    const m = new Map<string, Record<string, string>>()
    for (const r of trackingRows) {
      const clean: Record<string, string> = {}
      for (const [k, v] of Object.entries(r.values || {})) {
        clean[k] = v == null ? '' : String(v)
      }
      m.set(r.customer_id, clean)
    }
    return m
  }, [trackingRows])

  const colMap = useMemo(() => {
    const m = new Map<string, TaxReportColumn>()
    for (const c of taxColumns) m.set(c.column_key, c)
    return m
  }, [taxColumns])

  const getCellValue = (customerId: string, columnKey: string): string => {
    const vals = trackingMap.get(customerId)
    if (vals && Object.prototype.hasOwnProperty.call(vals, columnKey)) {
      return vals[columnKey] || ''
    }
    const col = colMap.get(columnKey)
    if (col && isDefaultUnsubmittedColumn(col)) {
      return DEFAULT_UNSUBMITTED_STATUS
    }
    return ''
  }

  // Cột mặc định dùng để thống kê tiến độ & filter (ưu tiên Q4/26, sau đó tới cột status đầu tiên)
  const effectiveSummaryKey = useMemo(() => {
    if (summaryColumnKey && statusColumns.some((c) => c.column_key === summaryColumnKey)) {
      return summaryColumnKey
    }
    const visibleStatusCols = visibleColumns.filter((c) => c.field_type === 'status_select')
    const q4Col = visibleStatusCols.find(
      (c) => c.column_key === 'bct_q4_26' || /\bq4\b/i.test(c.label)
    )
    return q4Col?.column_key || visibleStatusCols[0]?.column_key || statusColumns[0]?.column_key || ''
  }, [summaryColumnKey, statusColumns, visibleColumns])

  // Đếm số lượng theo từng trạng thái cho cột đang chọn (sau khi lọc PIC)
  const picFilteredCustomers = useMemo(() => {
    return activeCustomers.filter((c) => {
      if (picFilter === '__UNASSIGNED__') return !c.pic_name
      if (picFilter !== 'all') return c.pic_name === picFilter
      return true
    })
  }, [activeCustomers, picFilter])

  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>()
    let unfilled = 0
    if (!effectiveSummaryKey) return { counts, unfilled: picFilteredCustomers.length }

    const summaryCol = colMap.get(effectiveSummaryKey)
    const defaultForSummary = summaryCol && isDefaultUnsubmittedColumn(summaryCol) ? DEFAULT_UNSUBMITTED_STATUS : ''

    for (const c of picFilteredCustomers) {
      const vals = trackingMap.get(c.id)
      const val =
        vals && Object.prototype.hasOwnProperty.call(vals, effectiveSummaryKey)
          ? vals[effectiveSummaryKey] || ''
          : defaultForSummary
      if (!val) {
        unfilled += 1
      } else {
        counts.set(val, (counts.get(val) || 0) + 1)
      }
    }
    return { counts, unfilled }
  }, [picFilteredCustomers, trackingMap, effectiveSummaryKey, colMap])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const summaryCol = effectiveSummaryKey ? colMap.get(effectiveSummaryKey) : undefined
    const defaultForSummary = summaryCol && isDefaultUnsubmittedColumn(summaryCol) ? DEFAULT_UNSUBMITTED_STATUS : ''

    return picFilteredCustomers.filter((c) => {
      const vals = trackingMap.get(c.id) || {}
      if (effectiveSummaryKey && statusFilter !== 'all') {
        const cur = Object.prototype.hasOwnProperty.call(vals, effectiveSummaryKey)
          ? vals[effectiveSummaryKey] || ''
          : defaultForSummary
        if (statusFilter === UNFILLED_FILTER) {
          if (cur) return false
        } else if (cur !== statusFilter) {
          return false
        }
      }

      if (!q) return true
      const trackMatch = Object.values(vals).some((v) => v.toLowerCase().includes(q))
      return (
        (c.sheet_no || '').toLowerCase().includes(q) ||
        c.company_name.toLowerCase().includes(q) ||
        (c.identity_number || '').toLowerCase().includes(q) ||
        (c.tax_code || '').toLowerCase().includes(q) ||
        (c.pic_name || '').toLowerCase().includes(q) ||
        trackMatch
      )
    })
  }, [picFilteredCustomers, trackingMap, effectiveSummaryKey, statusFilter, search, colMap])

  const effectivePageSize = pageSize === 0 ? Math.max(1, filtered.length) : pageSize
  const totalPages = Math.max(1, Math.ceil(filtered.length / effectivePageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * effectivePageSize, safePage * effectivePageSize)

  const upsertCellMutation = useMutation({
    mutationFn: async ({
      customerId,
      columnKey,
      value
    }: {
      customerId: string
      columnKey: string
      value: string | null
    }) => {
      const prevVals = trackingMap.get(customerId) || {}
      const nextVals: Record<string, string> = { ...prevVals }
      for (const col of taxColumns) {
        if (
          isDefaultUnsubmittedColumn(col) &&
          !Object.prototype.hasOwnProperty.call(nextVals, col.column_key)
        ) {
          nextVals[col.column_key] = DEFAULT_UNSUBMITTED_STATUS
        }
      }
      nextVals[columnKey] = value || ''

      const { error } = await supabase.from('customer_tax_tracking').upsert(
        {
          customer_id: customerId,
          values: nextVals,
          updated_by: profile?.id || null
        },
        { onConflict: 'customer_id' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-tax-tracking'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteTrackingMutation = useMutation({
    mutationFn: async (customer: Customer) => {
      const { error } = await supabase
        .from('customer_tax_tracking')
        .delete()
        .eq('customer_id', customer.id)
      if (error) throw error
      return customer
    },
    onSuccess: (customer) => {
      toast.success(`Đã xóa dữ liệu tracking thuế của "${customer.company_name}"`)
      queryClient.invalidateQueries({ queryKey: ['customer-tax-tracking'] })
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const exportToExcel = () => {
    const rows = filtered.map((c) => {
      const row: Record<string, string> = {
        'No.': c.sheet_no || '',
        'Doanh nghiệp': c.company_name,
        'Số định danh': c.identity_number || '',
        MST: c.tax_code || '',
        PIC: c.pic_name || '',
        'Trạng thái KH': c.operating_status || ''
      }
      for (const col of visibleColumns) {
        row[col.label] = getCellValue(c.id, col.column_key)
      }
      return row
    })
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCaoThue_BCTC')
    XLSX.writeFile(wb, 'Tracking_Bao_Cao_Thue_BCTC_BongSen.xlsx')
    toast.success(`Đã xuất ${rows.length} dòng theo dõi ra Excel`)
  }

  const activePicOptions = picOptions.filter((p) => p.is_active)

  return (
    <div className="flex flex-col gap-2 lg:h-[calc(100vh-6.5rem)] lg:overflow-hidden">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-primary" />
            Báo cáo Thuế - BCTC
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tự động lấy danh sách khách hàng đang hoạt động ({activeCustomers.length} DN) để theo dõi tiến độ báo cáo Thuế hàng quý &amp; BCTC.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={() => setColumnsDialogOpen(true)}>
            <Columns3 className="h-4 w-4" />
            Thêm / Sửa cột ({visibleColumns.length})
          </Button>
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={() => setStatusDialogOpen(true)}>
            <Tag className="h-4 w-4" />
            Define giá trị trạng thái ({activeStatuses.length})
          </Button>
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={exportToExcel}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* Thanh thống kê tiến độ theo cột đang chọn */}
      {statusColumns.length > 0 && (
        <Card className="shrink-0">
          <CardContent className="px-2.5 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <span>Thống kê tiến độ theo cột:</span>
                <Select
                  value={effectiveSummaryKey}
                  onValueChange={(v) => {
                    setSummaryColumnKey(v)
                    setStatusFilter('all')
                    setPage(1)
                  }}
                >
                  <SelectTrigger className="h-7 w-44 text-xs bg-white font-semibold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusColumns.map((col) => (
                      <SelectItem key={col.column_key} value={col.column_key}>
                        {col.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <span className="text-xs text-slate-400">Bấm vào từng thẻ trạng thái bên dưới để lọc nhanh</span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setPage(1)
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  statusFilter === 'all'
                    ? 'border-primary bg-primary text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>Tất cả</span>
                <span className="font-bold">{picFilteredCustomers.length}</span>
              </button>

              {activeStatuses.map((st) => {
                const count = statusCounts.counts.get(st.label) || 0
                const isSelected = statusFilter === st.label
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(isSelected ? 'all' : st.label)
                      setPage(1)
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                      isSelected ? 'ring-2 ring-slate-900 ring-offset-1' : 'opacity-90 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: st.bg_color, color: st.text_color }}
                  >
                    <span>{st.label}</span>
                    <span className="font-bold">({count})</span>
                  </button>
                )
              })}

              <button
                type="button"
                onClick={() => {
                  setStatusFilter(statusFilter === UNFILLED_FILTER ? 'all' : UNFILLED_FILTER)
                  setPage(1)
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  statusFilter === UNFILLED_FILTER
                    ? 'border-slate-900 bg-slate-800 text-white'
                    : 'border-dashed border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>Chưa điền</span>
                <span className="font-bold">({statusCounts.unfilled})</span>
              </button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Bộ lọc tìm kiếm */}
      <Card className="shrink-0">
        <CardContent className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Tìm No., tên DN, CCCD, MST, PIC, ghi chú..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <Select
            value={picFilter}
            onValueChange={(v) => {
              setPicFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[125px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Lọc theo PIC" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả PIC</SelectItem>
              <SelectItem value="__UNASSIGNED__">Chưa gán PIC</SelectItem>
              {activePicOptions.map((p) => (
                <SelectItem key={p.id} value={p.name}>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                    {p.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[165px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Lọc trạng thái BCT" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái cột chọn</SelectItem>
              <SelectItem value={UNFILLED_FILTER}>Chưa điền</SelectItem>
              {activeStatuses.map((st) => (
                <SelectItem key={st.id} value={st.label}>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: st.bg_color, color: st.text_color }}
                  >
                    {st.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Bảng Tracking */}
      <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xs font-semibold">
            Danh sách tracking ({filtered.length} doanh nghiệp đang hoạt động)
          </CardTitle>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Hiển thị:</span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v))
                setPage(1)
              }}
            >
              <SelectTrigger className="h-6 w-24 text-[11px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25 dòng</SelectItem>
                <SelectItem value="50">50 dòng</SelectItem>
                <SelectItem value="100">100 dòng</SelectItem>
                <SelectItem value="0">Tất cả</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0 max-h-[70vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
          <table className="w-full text-sm text-left border-separate border-spacing-0">
            <thead className="text-xs text-slate-600 uppercase">
              <tr>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold">No.</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold">Doanh nghiệp</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold">Số định danh</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold">MST</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold">PIC</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold">Trạng thái</th>
                {visibleColumns.map((col) => (
                  <th
                    key={col.id}
                    className="sticky top-0 z-20 px-2 py-1.5 whitespace-nowrap font-semibold bg-blue-50 border-b border-l border-slate-200"
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <span>{col.label}</span>
                      {col.field_type === 'status_select' && (
                        <button
                          type="button"
                          onClick={() => setStatusDialogOpen(true)}
                          className="text-slate-400 hover:text-primary"
                          title="Define / sửa các giá trị trạng thái"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="sticky top-0 z-20 bg-slate-50 px-2 py-1.5 text-center whitespace-nowrap font-semibold border-b border-l border-slate-200">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="text-[9px] leading-tight [&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
              {loadingCustomers ? (
                <tr>
                  <td
                    colSpan={7 + visibleColumns.length}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Đang tải danh sách khách hàng đang hoạt động...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={7 + visibleColumns.length}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Không có doanh nghiệp nào phù hợp điều kiện lọc
                  </td>
                </tr>
              ) : (
                paginated.map((c) => {
                  const picColor = c.pic_name ? picColorMap.get(c.pic_name) || '#2563eb' : '#94a3b8'
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-2 py-0.5 font-mono text-[9px] text-slate-500 whitespace-nowrap">
                        {c.sheet_no || '—'}
                      </td>
                      <td className="px-2 py-0.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(`/customers/${c.id}`)}
                          className="inline-flex items-center gap-1 font-semibold text-[9.5px] leading-tight text-slate-900 hover:text-primary whitespace-nowrap"
                        >
                          <Building className="h-3 w-3 text-slate-400 shrink-0" />
                          <span>{c.company_name}</span>
                        </button>
                      </td>
                      <td className="px-2 py-0.5 font-mono text-[9px] text-slate-700 whitespace-nowrap">
                        {c.identity_number || '—'}
                      </td>
                      <td className="px-2 py-0.5 font-mono text-[9px] text-slate-700 whitespace-nowrap">
                        {c.tax_code || '—'}
                      </td>
                      <td className="px-2 py-0.5 whitespace-nowrap">
                        {c.pic_name ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-medium text-slate-700">
                            <span
                              className="h-1.5 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: picColor }}
                            />
                            {c.pic_name}
                          </span>
                        ) : (
                          <span className="text-[9px] text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2 py-0.5 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1.5 py-0 leading-[14px] bg-emerald-50 text-emerald-700 border-emerald-200"
                        >
                          {c.operating_status}
                        </Badge>
                      </td>

                      {visibleColumns.map((col) => {
                        const cellVal = getCellValue(c.id, col.column_key)

                        if (col.field_type === 'status_select') {
                          const style = cellVal ? statusStyleMap.get(cellVal) : undefined
                          const hasOption = !cellVal || activeStatuses.some((s) => s.label === cellVal)
                          return (
                            <td
                              key={col.id}
                              className="px-1.5 py-0.5 border-l border-slate-100 whitespace-nowrap"
                            >
                              <Select
                                value={cellVal || EMPTY_SELECT}
                                onValueChange={(v) =>
                                  upsertCellMutation.mutate({
                                    customerId: c.id,
                                    columnKey: col.column_key,
                                    value: v === EMPTY_SELECT ? null : v
                                  })
                                }
                              >
                                <SelectTrigger className="h-[22px] min-w-[112px] border-slate-200 bg-white px-1.5 py-0 text-[9px] [&_svg]:h-3 [&_svg]:w-3">
                                  <SelectValue>
                                    {cellVal ? (
                                      <span
                                        className="inline-flex items-center px-1.5 py-0 rounded-full text-[9px] leading-[15px] font-medium"
                                        style={{
                                          backgroundColor: style?.bg || '#e2e8f0',
                                          color: style?.text || '#334155'
                                        }}
                                      >
                                        {cellVal}
                                      </span>
                                    ) : (
                                      <span className="text-slate-300">— Chọn —</span>
                                    )}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={EMPTY_SELECT}>— Xóa chọn —</SelectItem>
                                  {activeStatuses.map((st) => (
                                    <SelectItem key={st.id} value={st.label}>
                                      <span
                                        className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                                        style={{
                                          backgroundColor: st.bg_color,
                                          color: st.text_color
                                        }}
                                      >
                                        {st.label}
                                      </span>
                                    </SelectItem>
                                  ))}
                                  {!hasOption && cellVal && (
                                    <SelectItem value={cellVal}>{cellVal}</SelectItem>
                                  )}
                                </SelectContent>
                              </Select>
                            </td>
                          )
                        }

                        if (col.field_type === 'select') {
                          return (
                            <td
                              key={col.id}
                              className="px-1.5 py-0.5 border-l border-slate-100 whitespace-nowrap"
                            >
                              <Select
                                value={cellVal || EMPTY_SELECT}
                                onValueChange={(v) =>
                                  upsertCellMutation.mutate({
                                    customerId: c.id,
                                    columnKey: col.column_key,
                                    value: v === EMPTY_SELECT ? null : v
                                  })
                                }
                              >
                                <SelectTrigger className="h-[22px] min-w-[105px] px-1.5 py-0 text-[9px] bg-white [&_svg]:h-3 [&_svg]:w-3">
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

                        return (
                          <td key={col.id} className="px-1.5 py-0.5 border-l border-slate-100">
                            <InlineTextCell
                              value={cellVal}
                              type={
                                col.field_type === 'date'
                                  ? 'date'
                                  : col.field_type === 'number'
                                    ? 'number'
                                    : 'text'
                              }
                              placeholder={col.label === 'Note' ? 'Ghi chú...' : 'Nhập...'}
                              onSave={(nextVal) =>
                                upsertCellMutation.mutate({
                                  customerId: c.id,
                                  columnKey: col.column_key,
                                  value: nextVal || null
                                })
                              }
                            />
                          </td>
                        )
                      })}
                      <td className="px-1.5 py-0.5 text-center border-l border-slate-100 whitespace-nowrap">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5"
                          title="Xóa dữ liệu tracking BCT/BCTC"
                          onClick={() => setDeleteTarget(c)}
                        >
                          <Trash2 className="h-3 w-3 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </CardContent>
        {totalPages > 1 && (
          <div className="shrink-0 flex items-center justify-between px-4 py-2 border-t border-slate-100 text-xs text-slate-500">
            <span>
              Trang {safePage} / {totalPages} (tổng {filtered.length} doanh nghiệp)
            </span>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <TaxColumnsDialog
        open={columnsDialogOpen}
        onOpenChange={setColumnsDialogOpen}
        columns={taxColumns}
      />
      <TaxStatusManagerDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        statusOptions={statusOptions}
        statusColumns={statusColumns}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Xác nhận xóa dữ liệu BCT - BCTC"
        description={`Bạn có chắc muốn xóa dữ liệu theo dõi BCT - BCTC của "${deleteTarget?.company_name}"? Thông tin doanh nghiệp trong menu Khách hàng vẫn được giữ nguyên.`}
        confirmText="Xóa dữ liệu"
        loading={deleteTrackingMutation.isPending}
        onConfirm={() => deleteTarget && deleteTrackingMutation.mutate(deleteTarget)}
      />
    </div>
  )
}
