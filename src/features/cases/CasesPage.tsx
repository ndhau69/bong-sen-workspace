import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Wallet
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { Permissions } from '@/lib/permissions'
import { formatCurrency, formatDate } from '@/lib/formatters'
import { calculateCaseProfit } from './caseCalculations'
import { CaseColumnsDialog } from './CaseColumnsDialog'
import { CasePillManagerDialog } from './CasePillManagerDialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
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
import type {
  CaseColumnConfig,
  CasePillOption,
  Customer,
  KanbanStatus,
  Profile,
  ServiceCase
} from '@/types/database'

const EMPTY_SELECT = '__EMPTY__'
const UNFILLED_FILING = '__UNFILLED__'

const SYSTEM_CASE_KEYS = new Set([
  'service_type_label',
  'company_name_display',
  'filing_status',
  'received_date',
  'quoted_price',
  'intermediary_price',
  'cost_amount',
  'profit_amount',
  'info_sender',
  'payment_status',
  'assigned_staff_id',
  'notes',
  'case_code',
  'due_date'
])

type SortMode = 'sheet_desc' | 'date_desc' | 'profit_desc'

function formatPlainNumber(amount: number | null | undefined): string {
  const n = Number(amount) || 0
  if (!n) return ''
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(n)
}

function mapFilingToKanban(filingStatus: string | null): KanbanStatus {
  const s = (filingStatus || '').toLowerCase()
  if (s.includes('hoàn tất') || s.includes('xong')) return 'completed'
  if (s.includes('đã nộp') || s.includes('nộp')) return 'waiting_authority'
  if (s.includes('ký') || s.includes('khách')) return 'waiting_customer'
  return 'new_received'
}

function getCaseCellValue(c: ServiceCase, key: string): string {
  switch (key) {
    case 'service_type_label':
      return c.service_type_label || c.service?.name || ''
    case 'company_name_display':
      return c.company_name_display || c.customer?.company_name || ''
    case 'filing_status':
      return c.filing_status || ''
    case 'received_date':
      return c.received_date || ''
    case 'quoted_price':
      return String(c.quoted_price ?? 0)
    case 'intermediary_price':
      return String(c.intermediary_price ?? 0)
    case 'cost_amount':
      return String(c.cost_amount ?? 0)
    case 'profit_amount':
      return String(c.profit_amount ?? 0)
    case 'info_sender':
      return c.info_sender || ''
    case 'payment_status':
      return c.payment_status || ''
    case 'assigned_staff_id':
      return c.assigned_staff?.full_name || ''
    case 'notes':
      return c.notes || ''
    case 'case_code':
      return c.case_code || ''
    case 'due_date':
      return c.due_date || ''
    default:
      return c.custom_fields?.[key] || ''
  }
}

function InlineTextCell({
  value,
  placeholder,
  bold,
  onSave
}: {
  value: string
  placeholder?: string
  bold?: boolean
  onSave: (nextVal: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const commit = () => {
    setEditing(false)
    const trimmed = draft.trim()
    if (trimmed !== value.trim()) onSave(trimmed)
  }

  if (editing) {
    return (
      <input
        type="text"
        autoFocus
        value={draft}
        placeholder={placeholder || ''}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'Escape') {
            setDraft(value)
            setEditing(false)
          }
        }}
        className={`h-[22px] w-full rounded border border-primary bg-white px-1 text-[9px] text-slate-900 focus:outline-none ${
          bold ? 'font-semibold text-[9.5px] min-w-[200px]' : 'min-w-[90px]'
        }`}
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className={`h-[22px] w-full rounded border border-transparent px-1 text-left whitespace-nowrap hover:border-slate-200 hover:bg-white ${
        bold ? 'font-semibold text-[9.5px] text-slate-900' : 'text-[9px] text-slate-800'
      }`}
    >
      {value ? (
        value
      ) : (
        <span className="italic text-slate-300">{placeholder || '—'}</span>
      )}
    </button>
  )
}

function InlineMoneyCell({
  amount,
  bold,
  onSave
}: {
  amount: number
  bold?: boolean
  onSave: (nextAmount: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(amount ? String(amount) : '')

  useEffect(() => {
    setDraft(amount ? String(amount) : '')
  }, [amount])

  const commit = () => {
    setEditing(false)
    const parsed = Number(draft.replace(/[^\d-]/g, '')) || 0
    if (parsed !== amount) onSave(parsed)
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
        className="h-[22px] w-20 rounded border border-primary bg-white px-1 text-right font-mono text-[9px] text-slate-900 focus:outline-none"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className={`h-[22px] w-full min-w-[52px] rounded border border-transparent px-1 text-right font-mono text-[9px] hover:border-slate-200 hover:bg-white ${
        bold ? 'font-semibold text-slate-900' : 'text-slate-700'
      }`}
    >
      {formatPlainNumber(amount) || <span className="text-slate-300">—</span>}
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
        className="h-[22px] w-24 rounded border border-primary bg-white px-1 text-[9px] text-slate-900 focus:outline-none"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="h-[22px] w-full min-w-[56px] rounded border border-transparent px-1 text-left font-mono text-[9px] text-slate-700 hover:border-slate-200 hover:bg-white"
    >
      {value ? formatDate(value) : <span className="text-slate-300">—</span>}
    </button>
  )
}

export function CasesPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()

  const canCreate = Permissions.canCreateCaseOrCustomer(profile?.role)

  const now = new Date()
  const currentYearStr = String(now.getFullYear())

  const [search, setSearch] = useState(searchParams.get('q') || '')
  const [yearFilter, setYearFilter] = useState(currentYearStr)
  const [monthFilter, setMonthFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [filingFilter, setFilingFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [senderFilter, setSenderFilter] = useState('all')
  const [sortMode, setSortMode] = useState<SortMode>('date_desc')
  const [pageSize, setPageSize] = useState(25)
  const [page, setPage] = useState(1)

  const [createOpen, setCreateOpen] = useState(false)
  const [columnsDialogOpen, setColumnsDialogOpen] = useState(false)
  const [typeManagerOpen, setTypeManagerOpen] = useState(false)
  const [filingManagerOpen, setFilingManagerOpen] = useState(false)
  const [paymentManagerOpen, setPaymentManagerOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ServiceCase | null>(null)

  const [form, setForm] = useState({
    customer_id: '',
    service_type_label: '',
    company_name_display: '',
    filing_status: 'Mới nhận',
    received_date: new Date().toISOString().slice(0, 10),
    quoted_price: '',
    intermediary_price: '',
    cost_amount: '',
    info_sender: '',
    payment_status: 'Chưa thanh toán',
    assigned_staff_id: '',
    notes: '',
    custom_fields: {} as Record<string, string>
  })

  const { data: staffList = [] } = useQuery({
    queryKey: ['cases-staff-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, employee_code')
        .eq('is_active', true)
        .order('full_name')
      if (error) throw error
      return data as Pick<Profile, 'id' | 'full_name' | 'employee_code'>[]
    }
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, customer_code, company_name, tax_code')
        .is('deleted_at', null)
        .order('company_name')
      if (error) throw error
      return data as Pick<Customer, 'id' | 'customer_code' | 'company_name' | 'tax_code'>[]
    }
  })

  useEffect(() => {
    const newForCustomer = searchParams.get('newForCustomer')
    if (newForCustomer) {
      const matched = customers.find((c) => c.id === newForCustomer)
      setForm((prev) => ({
        ...prev,
        customer_id: newForCustomer,
        company_name_display: matched?.company_name || prev.company_name_display
      }))
      setCreateOpen(true)
      searchParams.delete('newForCustomer')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, setSearchParams, customers])

  const { data: columns = [] } = useQuery({
    queryKey: ['case-column-configs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('case_column_configs')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return (data || []).map((c) => ({
        ...c,
        options: Array.isArray(c.options) ? c.options : []
      })) as CaseColumnConfig[]
    }
  })

  const { data: typeOptions = [] } = useQuery({
    queryKey: ['case-service-type-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('case_service_type_options')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as CasePillOption[]
    }
  })

  const { data: filingOptions = [] } = useQuery({
    queryKey: ['case-filing-status-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('case_filing_status_options')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as CasePillOption[]
    }
  })

  const { data: paymentOptions = [] } = useQuery({
    queryKey: ['case-payment-status-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('case_payment_status_options')
        .select('*')
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as CasePillOption[]
    }
  })

  const { data: cases = [], isLoading } = useQuery({
    queryKey: ['service-cases'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_cases')
        .select(
          '*, customer:customers(id, customer_code, company_name, tax_code, phone), service:services(id, code, name, category_id), assigned_staff:profiles!service_cases_assigned_staff_id_fkey(id, full_name, employee_code)'
        )
        .order('row_order', { ascending: true })
      if (error) throw error
      return (data || []) as unknown as ServiceCase[]
    }
  })

  const visibleColumns = useMemo(() => columns.filter((c) => c.is_visible), [columns])
  const customColumns = useMemo(() => columns.filter((c) => !c.is_system), [columns])

  const activeTypes = useMemo(() => typeOptions.filter((o) => o.is_active), [typeOptions])
  const activeFilings = useMemo(() => filingOptions.filter((o) => o.is_active), [filingOptions])
  const activePayments = useMemo(() => paymentOptions.filter((o) => o.is_active), [paymentOptions])

  const defaultFilingStatus = useMemo(
    () => activeFilings.find((f) => /mới\s*(nhận|nộp)/i.test(f.label))?.label || 'Mới nhận',
    [activeFilings]
  )
  const defaultPaymentStatus = useMemo(
    () => activePayments.find((p) => /chưa thanh toán/i.test(p.label))?.label || 'Chưa thanh toán',
    [activePayments]
  )

  const buildStyleMap = (list: CasePillOption[]) => {
    const m = new Map<string, { bg: string; text: string }>()
    for (const o of list) m.set(o.label, { bg: o.bg_color, text: o.text_color })
    return m
  }

  const typeStyleMap = useMemo(() => buildStyleMap(typeOptions), [typeOptions])
  const filingStyleMap = useMemo(() => buildStyleMap(filingOptions), [filingOptions])
  const paymentStyleMap = useMemo(() => buildStyleMap(paymentOptions), [paymentOptions])

  const yearOptions = useMemo(() => {
    const s = new Set<string>([currentYearStr])
    for (const c of cases) {
      const y = (c.received_date || '').slice(0, 4)
      if (/^\d{4}$/.test(y)) s.add(y)
    }
    return Array.from(s).sort((a, b) => Number(b) - Number(a))
  }, [cases, currentYearStr])

  const { senderOptions, hasEmptySender } = useMemo(() => {
    const s = new Set<string>()
    let hasEmpty = false
    for (const c of cases) {
      const v = (c.info_sender || '').trim()
      if (v) s.add(v)
      else hasEmpty = true
    }
    return {
      senderOptions: Array.from(s).sort((a, b) => a.localeCompare(b, 'vi')),
      hasEmptySender: hasEmpty
    }
  }, [cases])

  const baseBeforeFilingFilter = useMemo(() => {
    const q = search.trim().toLowerCase()
    return cases.filter((c) => {
      if (yearFilter !== 'all' || monthFilter !== 'all') {
        const [y, m] = (c.received_date || '').split('-')
        if (!y || !m) return false
        if (yearFilter !== 'all' && y !== yearFilter) return false
        if (monthFilter !== 'all' && String(Number(m)) !== monthFilter) return false
      }

      const typeVal = getCaseCellValue(c, 'service_type_label')
      const filingVal = getCaseCellValue(c, 'filing_status')
      const payVal = getCaseCellValue(c, 'payment_status')
      const companyVal = getCaseCellValue(c, 'company_name_display')
      const senderVal = (c.info_sender || '').trim()

      if (typeFilter !== 'all' && typeVal !== typeFilter) return false
      if (paymentFilter !== 'all' && payVal !== paymentFilter) return false
      if (senderFilter === '__EMPTY__' && senderVal !== '') return false
      if (senderFilter !== 'all' && senderFilter !== '__EMPTY__' && senderVal !== senderFilter) return false
      if (!q) return true

      const customMatch = Object.values(c.custom_fields || {}).some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
      return (
        c.case_code.toLowerCase().includes(q) ||
        typeVal.toLowerCase().includes(q) ||
        companyVal.toLowerCase().includes(q) ||
        filingVal.toLowerCase().includes(q) ||
        senderVal.toLowerCase().includes(q) ||
        (c.assigned_staff?.full_name || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q) ||
        customMatch
      )
    })
  }, [cases, search, yearFilter, monthFilter, typeFilter, paymentFilter, senderFilter])

  const filingSummary = useMemo(() => {
    const counts = new Map<string, number>()
    let unfilled = 0
    for (const c of baseBeforeFilingFilter) {
      const val = getCaseCellValue(c, 'filing_status').trim()
      if (!val) {
        unfilled += 1
      } else {
        counts.set(val, (counts.get(val) || 0) + 1)
      }
    }
    return { total: baseBeforeFilingFilter.length, counts, unfilled }
  }, [baseBeforeFilingFilter])

  const filtered = useMemo(() => {
    const list = baseBeforeFilingFilter.filter((c) => {
      const filingVal = getCaseCellValue(c, 'filing_status').trim()
      if (filingFilter === UNFILLED_FILING) return filingVal === ''
      if (filingFilter !== 'all' && filingVal !== filingFilter) return false
      return true
    })

    if (sortMode === 'date_desc') {
      return [...list].sort((a, b) => {
        const cmp = (b.received_date || '').localeCompare(a.received_date || '')
        if (cmp !== 0) return cmp
        return (b.row_order || 0) - (a.row_order || 0)
      })
    }
    if (sortMode === 'profit_desc') {
      return [...list].sort((a, b) => (Number(b.profit_amount) || 0) - (Number(a.profit_amount) || 0))
    }
    return [...list].sort((a, b) => (b.row_order || 0) - (a.row_order || 0))
  }, [baseBeforeFilingFilter, filingFilter, sortMode])

  const summary = useMemo(() => {
    let totalIntermediary = 0
    let totalProfit = 0
    let paidCount = 0
    for (const c of filtered) {
      totalIntermediary += Number(c.intermediary_price) || 0
      totalProfit += Number(c.profit_amount) || 0
      if ((c.payment_status || '').toLowerCase().includes('đã thanh toán')) paidCount += 1
    }
    return { totalCount: filtered.length, totalIntermediary, totalProfit, paidCount }
  }, [filtered])

  const effectivePageSize = pageSize === 0 ? Math.max(1, filtered.length) : pageSize
  const totalPages = Math.max(1, Math.ceil(filtered.length / effectivePageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * effectivePageSize, safePage * effectivePageSize)

  const updateCellMutation = useMutation({
    mutationFn: async ({
      record,
      columnKey,
      value
    }: {
      record: ServiceCase
      columnKey: string
      value: string | number | null
    }) => {
      if (SYSTEM_CASE_KEYS.has(columnKey)) {
        const updates: Record<string, unknown> = { [columnKey]: value }

        if (columnKey === 'filing_status') {
          updates.kanban_status = mapFilingToKanban(String(value || ''))
        }

        if (columnKey === 'quoted_price' || columnKey === 'intermediary_price' || columnKey === 'cost_amount') {
          const quoted = columnKey === 'quoted_price' ? Number(value) || 0 : Number(record.quoted_price) || 0
          const inter =
            columnKey === 'intermediary_price' ? Number(value) || 0 : Number(record.intermediary_price) || 0
          const cost = columnKey === 'cost_amount' ? Number(value) || 0 : Number(record.cost_amount) || 0
          updates.profit_amount = calculateCaseProfit(quoted, inter, cost)
        }

        if (columnKey === 'service_type_label' || columnKey === 'company_name_display') {
          const nextLoai =
            columnKey === 'service_type_label' ? String(value || '') : record.service_type_label || ''
          const nextCty =
            columnKey === 'company_name_display' ? String(value || '') : record.company_name_display || ''
          updates.procedure_name = [nextLoai, nextCty].filter(Boolean).join(' - ') || record.procedure_name
        }

        const { error } = await supabase.from('service_cases').update(updates).eq('id', record.id)
        if (error) throw error
      } else {
        const nextCustom = { ...(record.custom_fields || {}) }
        if (value === null || value === '') delete nextCustom[columnKey]
        else nextCustom[columnKey] = String(value)
        const { error } = await supabase
          .from('service_cases')
          .update({ custom_fields: nextCustom })
          .eq('id', record.id)
        if (error) throw error
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-cases'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-cases'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      const loai = form.service_type_label.trim()
      const cty = form.company_name_display.trim()
      if (!cty) throw new Error('Vui lòng nhập tên Công ty')
      const quoted = Number(form.quoted_price) || 0
      const rawInter = Number(form.intermediary_price) || 0
      const cost = Number(form.cost_amount) || 0
      const profit = calculateCaseProfit(quoted, rawInter, cost)
      const inter =
        form.intermediary_price.trim() === '' && cost === 0 && profit > 0 ? profit : rawInter

      const cleanedCustom: Record<string, string> = {}
      for (const [k, v] of Object.entries(form.custom_fields)) {
        if ((v || '').trim()) cleanedCustom[k] = v.trim()
      }

      const { data: created, error } = await supabase
        .from('service_cases')
        .insert({
          case_code: '',
          customer_id: form.customer_id || null,
          service_id: null,
          procedure_name: [loai, cty].filter(Boolean).join(' - '),
          service_type_label: loai || null,
          company_name_display: cty,
          filing_status: form.filing_status || 'Mới nhận',
          kanban_status: mapFilingToKanban(form.filing_status),
          received_date: form.received_date || new Date().toISOString().slice(0, 10),
          quoted_price: quoted,
          intermediary_price: inter,
          cost_amount: cost,
          profit_amount: profit,
          info_sender: form.info_sender.trim() || null,
          payment_status: form.payment_status || 'Chưa thanh toán',
          notes: form.notes.trim() || null,
          custom_fields: cleanedCustom,
          assigned_staff_id: form.assigned_staff_id || profile?.id || null,
          created_by: profile?.id || null
        })
        .select()
        .single()
      if (error) throw error
      return created
    },
    onSuccess: (created) => {
      toast.success(`Đã thêm hồ sơ ${created.case_code || ''}`)
      queryClient.invalidateQueries({ queryKey: ['service-cases'] })
      setCreateOpen(false)
      setForm({
        customer_id: '',
        service_type_label: activeTypes[0]?.label || '',
        company_name_display: '',
        filing_status: defaultFilingStatus,
        received_date: new Date().toISOString().slice(0, 10),
        quoted_price: '',
        intermediary_price: '',
        cost_amount: '',
        info_sender: '',
        payment_status: defaultPaymentStatus,
        assigned_staff_id: profile?.id || '',
        notes: '',
        custom_fields: {}
      })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteMutation = useMutation({
    mutationFn: async (c: ServiceCase) => {
      const { error } = await supabase.from('service_cases').delete().eq('id', c.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa hồ sơ')
      queryClient.invalidateQueries({ queryKey: ['service-cases'] })
      queryClient.invalidateQueries({ queryKey: ['other-debt-cases'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-cases'] })
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const exportToExcel = () => {
    const rows = filtered.map((c) => {
      const obj: Record<string, string | number> = {}
      for (const col of visibleColumns) {
        if (col.field_type === 'currency') {
          obj[col.label] = Number(getCaseCellValue(c, col.column_key)) || 0
        } else if (col.field_type === 'date') {
          const raw = getCaseCellValue(c, col.column_key)
          obj[col.label] = raw ? formatDate(raw) : ''
        } else {
          obj[col.label] = getCaseCellValue(c, col.column_key)
        }
      }
      return obj
    })
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'DV_KHAC_2026')
    XLSX.writeFile(wb, 'Ho_So_Dich_Vu_BongSen.xlsx')
    toast.success(`Đã xuất ${rows.length} hồ sơ ra Excel`)
  }

  const formProfitPreview = calculateCaseProfit(
    form.quoted_price,
    form.intermediary_price,
    form.cost_amount
  )

  return (
    <div className="flex flex-col gap-2 lg:h-[calc(100vh-6.5rem)] lg:overflow-hidden">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900">Quản lý Hồ sơ dịch vụ</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi doanh thu, chi phí, lợi nhuận &amp; tiến độ hồ sơ theo cấu trúc DV KHÁC_2026; hỗ trợ thêm cột &amp; tự define droplist.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          {canCreate && (
            <Button
              size="sm"
              className="whitespace-nowrap"
              onClick={() => {
                setForm((prev) => ({
                  ...prev,
                  service_type_label: prev.service_type_label || activeTypes[0]?.label || '',
                  filing_status: defaultFilingStatus,
                  payment_status: defaultPaymentStatus,
                  assigned_staff_id: prev.assigned_staff_id || profile?.id || ''
                }))
                setCreateOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Tiếp nhận hồ sơ
            </Button>
          )}
          {canCreate && (
            <Button
              variant="outline"
              size="sm"
              className="whitespace-nowrap"
              onClick={() => setColumnsDialogOpen(true)}
            >
              <Columns3 className="h-4 w-4" />
              Tùy chỉnh cột ({visibleColumns.length})
            </Button>
          )}
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={exportToExcel}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* KPI tổng hợp */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2">
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Tổng số hồ sơ (theo bộ lọc)</div>
              <div className="text-base font-bold text-slate-900">
                {summary.totalCount}{' '}
                <span className="text-[11px] font-normal text-emerald-600">
                  ({summary.paidCount} đã thanh toán)
                </span>
              </div>
            </div>
            <Briefcase className="h-5 w-5 text-blue-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Tổng Giá TG</div>
              <div className="text-base font-bold text-slate-900">
                {formatCurrency(summary.totalIntermediary)}
              </div>
            </div>
            <Wallet className="h-5 w-5 text-indigo-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Tổng LN</div>
              <div className="text-base font-bold text-emerald-700">
                {formatCurrency(summary.totalProfit)}
              </div>
            </div>
            <TrendingUp className="h-5 w-5 text-emerald-500/70" />
          </CardContent>
        </Card>
      </div>

      {/* Thanh thống kê nhanh theo Trạng thái xử lý */}
      {activeFilings.length > 0 && (
        <Card className="shrink-0">
          <CardContent className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFilingFilter('all')
                setPage(1)
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                filingFilter === 'all'
                  ? 'border-primary bg-primary text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>Tất cả</span>
              <span className="font-bold">{filingSummary.total}</span>
            </button>

            {activeFilings.map((st) => {
              const count = filingSummary.counts.get(st.label) || 0
              const isSelected = filingFilter === st.label
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setFilingFilter(isSelected ? 'all' : st.label)
                    setPage(1)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    isSelected
                      ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-1 dark:ring-offset-slate-900'
                      : 'opacity-90 hover:opacity-100'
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
                setFilingFilter(filingFilter === UNFILLED_FILING ? 'all' : UNFILLED_FILING)
                setPage(1)
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                filingFilter === UNFILLED_FILING
                  ? 'border-slate-900 bg-slate-800 text-white'
                  : 'border-dashed border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>Chưa điền</span>
              <span className="font-bold">({filingSummary.unfilled})</span>
            </button>
          </CardContent>
        </Card>
      )}

      {/* Bộ lọc gọn */}
      <Card className="shrink-0">
        <CardContent className="px-2.5 py-1.5 flex flex-wrap xl:flex-nowrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[140px]">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Tìm công ty, loại DV, người gửi, ghi chú..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <Select
            value={yearFilter}
            onValueChange={(v) => {
              setYearFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs shrink-0">
              <SelectValue placeholder="Năm" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả năm</SelectItem>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={y}>
                  Năm {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={monthFilter}
            onValueChange={(v) => {
              setMonthFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs shrink-0">
              <SelectValue placeholder="Tháng" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả tháng</SelectItem>
              {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((m) => (
                <SelectItem key={m} value={m}>
                  Tháng {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={typeFilter}
            onValueChange={(v) => {
              setTypeFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs shrink-0">
              <SelectValue placeholder="Loại dịch vụ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả loại dịch vụ</SelectItem>
              {activeTypes.map((t) => (
                <SelectItem key={t.id} value={t.label}>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: t.bg_color, color: t.text_color }}
                  >
                    {t.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filingFilter}
            onValueChange={(v) => {
              setFilingFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs shrink-0">
              <SelectValue placeholder="Trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              <SelectItem value={UNFILLED_FILING}>Chưa điền</SelectItem>
              {activeFilings.map((f) => (
                <SelectItem key={f.id} value={f.label}>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: f.bg_color, color: f.text_color }}
                  >
                    {f.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={paymentFilter}
            onValueChange={(v) => {
              setPaymentFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs shrink-0">
              <SelectValue placeholder="TTTT" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả TTTT</SelectItem>
              {activePayments.map((p) => (
                <SelectItem key={p.id} value={p.label}>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: p.bg_color, color: p.text_color }}
                  >
                    {p.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={senderFilter}
            onValueChange={(v) => {
              setSenderFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs shrink-0">
              <SelectValue placeholder="Người gửi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả người gửi</SelectItem>
              {senderOptions.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
              {hasEmptySender && <SelectItem value="__EMPTY__">(Chưa có người gửi)</SelectItem>}
            </SelectContent>
          </Select>
          <Select value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date_desc">Ngày mới → cũ</SelectItem>
              <SelectItem value="sheet_desc">Mới nhập gần nhất</SelectItem>
              <SelectItem value="profit_desc">LN cao → thấp</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Bảng Hồ sơ dịch vụ */}
      <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xs font-semibold">
            Danh sách hồ sơ dịch vụ ({filtered.length})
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
          <table className="w-full text-left border-separate border-spacing-0">
            <thead className="text-[10px] text-slate-600 uppercase">
              <tr>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-1 py-1.5 text-center whitespace-nowrap font-semibold">
                  Thao tác
                </th>
                {visibleColumns.map((col) => {
                  const hasGear =
                    canCreate &&
                    (col.field_type === 'type_select' ||
                      col.field_type === 'filing_select' ||
                      col.field_type === 'payment_select')
                  return (
                    <th
                      key={col.id}
                      className={`sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-1 py-1.5 whitespace-nowrap font-semibold ${
                        col.field_type === 'currency' ? 'text-right' : ''
                      }`}
                    >
                      <div className="inline-flex items-center gap-1">
                        <span>{col.label}</span>
                        {hasGear && (
                          <button
                            type="button"
                            onClick={() => {
                              if (col.field_type === 'type_select') setTypeManagerOpen(true)
                              else if (col.field_type === 'filing_select') setFilingManagerOpen(true)
                              else setPaymentManagerOpen(true)
                            }}
                            className="text-slate-400 hover:text-primary"
                            title={`Define ${col.label}`}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className="text-[9px] leading-tight [&_td]:border-b [&_td]:border-slate-100 dark:[&_td]:border-slate-800 [&_tr:last-child_td]:border-b-0">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + 1}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Đang tải dữ liệu hồ sơ dịch vụ...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + 1}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Không có hồ sơ dịch vụ phù hợp
                  </td>
                </tr>
              ) : (
                paginated.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-1 py-0.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5"
                          title="Mở chi tiết & quy trình"
                          onClick={() => navigate(`/cases/${c.id}`)}
                        >
                          <Eye className="h-3 w-3 text-slate-600" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5"
                          title="Xóa hồ sơ"
                          onClick={() => setDeleteTarget(c)}
                        >
                          <Trash2 className="h-3 w-3 text-red-500" />
                        </Button>
                      </div>
                    </td>
                    {visibleColumns.map((col) => {
                      const rawVal = getCaseCellValue(c, col.column_key)

                      if (
                        col.field_type === 'type_select' ||
                        col.field_type === 'filing_select' ||
                        col.field_type === 'payment_select'
                      ) {
                        const list =
                          col.field_type === 'type_select'
                            ? activeTypes
                            : col.field_type === 'filing_select'
                              ? activeFilings
                              : activePayments
                        const styleMap =
                          col.field_type === 'type_select'
                            ? typeStyleMap
                            : col.field_type === 'filing_select'
                              ? filingStyleMap
                              : paymentStyleMap
                        const style = rawVal ? styleMap.get(rawVal) : undefined
                        const hasOption = !rawVal || list.some((o) => o.label === rawVal)

                        return (
                          <td key={col.id} className="px-1 py-0.5 whitespace-nowrap">
                            <Select
                              value={rawVal || EMPTY_SELECT}
                              onValueChange={(v) =>
                                updateCellMutation.mutate({
                                  record: c,
                                  columnKey: col.column_key,
                                  value: v === EMPTY_SELECT ? null : v
                                })
                              }
                            >
                              <SelectTrigger className="h-[22px] w-auto min-w-0 border-slate-200 bg-white px-1 py-0 text-[9px] gap-0.5 [&_svg]:h-3 [&_svg]:w-3">
                                <SelectValue>
                                  {rawVal ? (
                                    <span
                                      className="inline-flex items-center px-1.5 py-0 rounded-full text-[9px] leading-[15px] font-medium whitespace-nowrap"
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
                                {list.map((opt) => (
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

                      if (col.column_key === 'assigned_staff_id') {
                        return (
                          <td key={col.id} className="px-1 py-0.5 whitespace-nowrap">
                            <Select
                              value={c.assigned_staff_id || EMPTY_SELECT}
                              onValueChange={(v) =>
                                updateCellMutation.mutate({
                                  record: c,
                                  columnKey: 'assigned_staff_id',
                                  value: v === EMPTY_SELECT ? null : v
                                })
                              }
                            >
                              <SelectTrigger className="h-[22px] w-auto min-w-0 px-1 py-0 text-[9px] bg-white gap-0.5 [&_svg]:h-3 [&_svg]:w-3">
                                <SelectValue placeholder="— Chọn —">
                                  {c.assigned_staff?.full_name || (
                                    <span className="text-slate-300">— Chọn —</span>
                                  )}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={EMPTY_SELECT}>— Chưa gán —</SelectItem>
                                {staffList.map((s) => (
                                  <SelectItem key={s.id} value={s.id}>
                                    {s.full_name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                        )
                      }

                      if (col.field_type === 'select') {
                        return (
                          <td key={col.id} className="px-1 py-0.5 whitespace-nowrap">
                            <Select
                              value={rawVal || EMPTY_SELECT}
                              onValueChange={(v) =>
                                updateCellMutation.mutate({
                                  record: c,
                                  columnKey: col.column_key,
                                  value: v === EMPTY_SELECT ? null : v
                                })
                              }
                            >
                              <SelectTrigger className="h-[22px] w-auto min-w-0 px-1 py-0 text-[9px] bg-white gap-0.5 [&_svg]:h-3 [&_svg]:w-3">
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
                          <td key={col.id} className="px-0.5 py-0.5 whitespace-nowrap">
                            <InlineMoneyCell
                              amount={Number(rawVal) || 0}
                              bold={col.column_key === 'profit_amount'}
                              onSave={(nextAmount) =>
                                updateCellMutation.mutate({
                                  record: c,
                                  columnKey: col.column_key,
                                  value: SYSTEM_CASE_KEYS.has(col.column_key)
                                    ? nextAmount
                                    : String(nextAmount)
                                })
                              }
                            />
                          </td>
                        )
                      }

                      if (col.field_type === 'date') {
                        return (
                          <td key={col.id} className="px-0.5 py-0.5 whitespace-nowrap">
                            <InlineDateCell
                              value={rawVal}
                              onSave={(nextDate) =>
                                updateCellMutation.mutate({
                                  record: c,
                                  columnKey: col.column_key,
                                  value: nextDate
                                })
                              }
                            />
                          </td>
                        )
                      }

                      if (col.column_key === 'case_code') {
                        return (
                          <td key={col.id} className="px-2 py-0.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => navigate(`/cases/${c.id}`)}
                              className="font-mono text-[9px] font-semibold text-primary hover:underline"
                            >
                              {rawVal}
                            </button>
                          </td>
                        )
                      }

                      return (
                        <td key={col.id} className="px-1 py-0.5 whitespace-nowrap">
                          <InlineTextCell
                            value={rawVal}
                            bold={col.column_key === 'company_name_display'}
                            placeholder={col.column_key === 'notes' ? 'Ghi chú...' : '—'}
                            onSave={(nextVal) =>
                              updateCellMutation.mutate({
                                record: c,
                                columnKey: col.column_key,
                                value: nextVal || null
                              })
                            }
                          />
                        </td>
                      )
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
        {totalPages > 1 && (
          <div className="shrink-0 flex items-center justify-between px-4 py-2 border-t border-slate-100 text-xs text-slate-500">
            <span>
              Trang {safePage} / {totalPages} (tổng {filtered.length} hồ sơ)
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

      {/* Dialog Tiếp nhận hồ sơ mới */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl p-4 gap-2 max-h-[95vh] overflow-y-auto">
          <DialogHeader className="pb-1">
            <DialogTitle className="text-base">Tiếp nhận hồ sơ dịch vụ mới</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              createMutation.mutate()
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Loại dịch vụ *</Label>
                <Select
                  value={form.service_type_label}
                  onValueChange={(v) => setForm({ ...form, service_type_label: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Chọn loại dịch vụ" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeTypes.map((t) => (
                      <SelectItem key={t.id} value={t.label}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Trạng thái</Label>
                <Select
                  value={form.filing_status}
                  onValueChange={(v) => setForm({ ...form, filing_status: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {activeFilings.map((f) => (
                      <SelectItem key={f.id} value={f.label}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Tên Công ty *</Label>
                <Input
                  required
                  className="h-8 text-xs"
                  placeholder="VD: Đông Dương Xanh, Phúc Hưng..."
                  value={form.company_name_display}
                  onChange={(e) => setForm({ ...form, company_name_display: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Ngày</Label>
                <Input
                  type="date"
                  className="h-8 text-xs"
                  value={form.received_date}
                  onChange={(e) => setForm({ ...form, received_date: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">TTTT</Label>
                <Select
                  value={form.payment_status}
                  onValueChange={(v) => setForm({ ...form, payment_status: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {activePayments.map((p) => (
                      <SelectItem key={p.id} value={p.label}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Giá KH (VNĐ)</Label>
                <Input
                  type="number"
                  min={0}
                  className="h-8 text-xs"
                  value={form.quoted_price}
                  onChange={(e) => setForm({ ...form, quoted_price: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Giá TG (VNĐ)</Label>
                <Input
                  type="number"
                  min={0}
                  className="h-8 text-xs"
                  value={form.intermediary_price}
                  onChange={(e) => setForm({ ...form, intermediary_price: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">CP (VNĐ)</Label>
                <Input
                  type="number"
                  min={0}
                  className="h-8 text-xs"
                  value={form.cost_amount}
                  onChange={(e) => setForm({ ...form, cost_amount: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">LN (Tự tính)</Label>
                <Input
                  readOnly
                  value={formatCurrency(formProfitPreview)}
                  className="h-8 text-xs bg-slate-50 font-semibold"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Người gửi</Label>
                <Input
                  className="h-8 text-xs"
                  placeholder="VD: Hân CKS, Bút CKS, KH..."
                  value={form.info_sender}
                  onChange={(e) => setForm({ ...form, info_sender: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Người làm</Label>
                <Select
                  value={form.assigned_staff_id || profile?.id || EMPTY_SELECT}
                  onValueChange={(v) =>
                    setForm({ ...form, assigned_staff_id: v === EMPTY_SELECT ? '' : v })
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Chọn người làm" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={EMPTY_SELECT}>— Chưa gán —</SelectItem>
                    {staffList.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Ghi chú</Label>
                <Input
                  className="h-8 text-xs"
                  placeholder="Ghi chú..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>

              {customColumns.map((col) => (
                <div key={col.id} className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">{col.label}</Label>
                  {col.field_type === 'select' ? (
                    <Select
                      value={form.custom_fields[col.column_key] || EMPTY_SELECT}
                      onValueChange={(v) =>
                        setForm((prev) => ({
                          ...prev,
                          custom_fields: {
                            ...prev.custom_fields,
                            [col.column_key]: v === EMPTY_SELECT ? '' : v
                          }
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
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
                  ) : (
                    <Input
                      className="h-8 text-xs"
                      type={col.field_type === 'date' ? 'date' : col.field_type === 'number' ? 'number' : 'text'}
                      value={form.custom_fields[col.column_key] || ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          custom_fields: { ...prev.custom_fields, [col.column_key]: e.target.value }
                        }))
                      }
                    />
                  )}
                </div>
              ))}
            </div>

            <DialogFooter className="pt-1">
              <Button type="button" size="sm" variant="outline" onClick={() => setCreateOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <CaseColumnsDialog
        open={columnsDialogOpen}
        onOpenChange={setColumnsDialogOpen}
        columns={columns}
      />

      <CasePillManagerDialog
        open={typeManagerOpen}
        onOpenChange={setTypeManagerOpen}
        title="Define Loại dịch vụ"
        description="Thêm, sửa tên, đổi màu thẻ cho droplist cột Loại."
        tableName="case_service_type_options"
        recordField="service_type_label"
        queryKey="case-service-type-options"
        options={typeOptions}
      />

      <CasePillManagerDialog
        open={filingManagerOpen}
        onOpenChange={setFilingManagerOpen}
        title="Define Trạng thái"
        description="Thêm, sửa tên, đổi màu thẻ cho droplist cột Trạng thái."
        tableName="case_filing_status_options"
        recordField="filing_status"
        queryKey="case-filing-status-options"
        options={filingOptions}
      />

      <CasePillManagerDialog
        open={paymentManagerOpen}
        onOpenChange={setPaymentManagerOpen}
        title="Define TTTT"
        description="Thêm, sửa tên, đổi màu thẻ cho droplist cột TTTT."
        tableName="case_payment_status_options"
        recordField="payment_status"
        queryKey="case-payment-status-options"
        options={paymentOptions}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Xác nhận xóa hồ sơ"
        description={`Bạn có chắc muốn xóa hồ sơ "${deleteTarget?.company_name_display || deleteTarget?.case_code}"?`}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
      />
    </div>
  )
}
