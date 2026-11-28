import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  Trash2,
  Wallet,
  X
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { sortBySheetNo } from '@/features/customers/customerColumns'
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
import type { Customer, DvktCustomerDebt, DvktDebtPeriod } from '@/types/database'

type DebtFilter = 'all' | 'has_debt' | 'zero_debt'
type SortMode = 'sheet_no' | 'debt_desc' | 'name_asc'

const isCarryOverPeriod = (periodKey: string) => periodKey.endsWith('_con')

function isDefaultYearPeriod(year: number, periodKey: string): boolean {
  const prevYear = year - 1
  const yy = String(year).slice(-2)
  return (
    periodKey === `${prevYear}_con` ||
    periodKey === `q1_${yy}` ||
    periodKey === `q2_${yy}` ||
    periodKey === `q3_${yy}` ||
    periodKey === `q4_${yy}`
  )
}

function formatPlainMoney(amount: number): string {
  const n = Number(amount) || 0
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(n)
}

function toPeriodKey(year: number, label: string): string {
  const slug = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
  return `${year}_${slug || Date.now()}`
}

function buildDefaultPeriodsForYear(year: number) {
  const prevYear = year - 1
  const yy = String(year).slice(-2)
  return [
    { period_key: `${prevYear}_con`, label: `${prevYear} CÒN`, sort_order: 1, debt_year: year, is_active: true },
    { period_key: `q1_${yy}`, label: `Q1/${yy}`, sort_order: 2, debt_year: year, is_active: true },
    { period_key: `q2_${yy}`, label: `Q2/${yy}`, sort_order: 3, debt_year: year, is_active: true },
    { period_key: `q3_${yy}`, label: `Q3/${yy}`, sort_order: 4, debt_year: year, is_active: true },
    { period_key: `q4_${yy}`, label: `Q4/${yy}`, sort_order: 5, debt_year: year, is_active: true }
  ]
}

function InlineDebtMoneyCell({
  amount,
  mutedZero,
  onSave
}: {
  amount: number
  mutedZero?: boolean
  onSave: (nextAmount: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(amount ? String(amount) : '')

  useEffect(() => {
    setDraft(amount ? String(amount) : '')
  }, [amount])

  const commit = () => {
    setEditing(false)
    const normalized = draft.replace(/[^\d-]/g, '')
    const parsed = normalized && normalized !== '-' ? Number(normalized) : 0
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
        className="h-[20px] w-16 rounded border border-primary bg-white px-0.5 text-right font-mono text-[8.5px] text-slate-900 focus:outline-none"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className={`h-[20px] w-full min-w-[32px] rounded border border-transparent px-0.5 text-right font-mono text-[8px] tabular-nums hover:border-slate-200 hover:bg-white ${
        amount < 0
          ? 'text-blue-700 font-medium'
          : amount === 0 && mutedZero
            ? 'text-slate-300'
            : 'text-slate-800'
      }`}
    >
      {amount === 0 ? '0' : formatPlainMoney(amount)}
    </button>
  )
}

export function FinancePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const currentYear = new Date().getFullYear()

  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
  const [search, setSearch] = useState('')
  const [debtFilter, setDebtFilter] = useState<DebtFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('debt_desc')
  const [pageSize, setPageSize] = useState<number>(25)
  const [page, setPage] = useState(1)

  const [addPeriodOpen, setAddPeriodOpen] = useState(false)
  const [newPeriodLabel, setNewPeriodLabel] = useState('')
  const [addYearOpen, setAddYearOpen] = useState(false)
  const [newYearInput, setNewYearInput] = useState(String(currentYear + 1))
  const [deleteCustomerTarget, setDeleteCustomerTarget] = useState<Customer | null>(null)
  const [deletePeriodTarget, setDeletePeriodTarget] = useState<DvktDebtPeriod | null>(null)

  const { data: customers = [], isLoading: loadingCustomers } = useQuery({
    queryKey: ['debt-customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .is('deleted_at', null)
      if (error) throw error
      return ((data || []) as Customer[]).sort(sortBySheetNo)
    }
  })

  const { data: allPeriods = [] } = useQuery({
    queryKey: ['dvkt-debt-periods'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dvkt_debt_periods')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
      if (error) throw error
      return data as DvktDebtPeriod[]
    }
  })

  const { data: debtRows = [] } = useQuery({
    queryKey: ['dvkt-customer-debts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('dvkt_customer_debts').select('*')
      if (error) throw error
      return data as DvktCustomerDebt[]
    }
  })

  const yearOptions = useMemo(() => {
    const s = new Set<number>([currentYear, currentYear + 1])
    for (const p of allPeriods) {
      if (p.debt_year) s.add(p.debt_year)
    }
    return Array.from(s).sort((a, b) => b - a)
  }, [allPeriods, currentYear])

  const periods = useMemo(
    () => allPeriods.filter((p) => p.debt_year === selectedYear),
    [allPeriods, selectedYear]
  )

  const createYearMutation = useMutation({
    mutationFn: async (year: number) => {
      if (!Number.isInteger(year) || year < 2020 || year > 2100) {
        throw new Error('Năm không hợp lệ')
      }
      const rows = buildDefaultPeriodsForYear(year)
      const { error } = await supabase
        .from('dvkt_debt_periods')
        .upsert(rows, { onConflict: 'period_key', ignoreDuplicates: true })
      if (error) throw error
      return year
    },
    onSuccess: (year) => {
      setSelectedYear(year)
      setPage(1)
      setAddYearOpen(false)
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-periods'] })
      toast.success(`Đã mở bảng công nợ năm ${year} (kèm cột ${year - 1} CÒN)`)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const handleSelectYear = (yearStr: string) => {
    const yr = Number(yearStr)
    const exists = allPeriods.some((p) => p.debt_year === yr)
    if (!exists) {
      createYearMutation.mutate(yr)
    } else {
      setSelectedYear(yr)
      setPage(1)
    }
  }

  const debtMap = useMemo(() => {
    const map = new Map<string, Map<string, { receivable: number; paid: number }>>()
    for (const r of debtRows) {
      let inner = map.get(r.customer_id)
      if (!inner) {
        inner = new Map()
        map.set(r.customer_id, inner)
      }
      inner.set(r.period_key, {
        receivable: Number(r.receivable_amount) || 0,
        paid: Number(r.paid_amount) || 0
      })
    }
    return map
  }, [debtRows])

  const upsertDebtMutation = useMutation({
    mutationFn: async ({
      customerId,
      periodKey,
      receivable,
      paid
    }: {
      customerId: string
      periodKey: string
      receivable: number
      paid: number
    }) => {
      const { error } = await supabase.from('dvkt_customer_debts').upsert(
        {
          customer_id: customerId,
          period_key: periodKey,
          receivable_amount: receivable,
          paid_amount: paid
        },
        { onConflict: 'customer_id,period_key' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dvkt-customer-debts'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const addPeriodMutation = useMutation({
    mutationFn: async () => {
      const label = newPeriodLabel.trim()
      if (!label) throw new Error('Vui lòng nhập tên kỳ (VD: Điều chỉnh...)')
      const maxOrder = periods.reduce((m, p) => Math.max(m, p.sort_order), 0)
      const { error } = await supabase.from('dvkt_debt_periods').insert({
        period_key: toPeriodKey(selectedYear, label),
        label,
        debt_year: selectedYear,
        sort_order: maxOrder + 1,
        is_active: true
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success(`Đã thêm kỳ mới cho năm ${selectedYear}`)
      setNewPeriodLabel('')
      setAddPeriodOpen(false)
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-periods'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteCustomerDebtMutation = useMutation({
    mutationFn: async (customer: Customer) => {
      const periodKeys = periods.map((p) => p.period_key)
      if (periodKeys.length > 0) {
        const { error } = await supabase
          .from('dvkt_customer_debts')
          .delete()
          .eq('customer_id', customer.id)
          .in('period_key', periodKeys)
        if (error) throw error
      }
      return customer
    },
    onSuccess: (customer) => {
      toast.success(`Đã xóa dữ liệu công nợ năm ${selectedYear} của "${customer.company_name}"`)
      queryClient.invalidateQueries({ queryKey: ['dvkt-customer-debts'] })
      setDeleteCustomerTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deletePeriodMutation = useMutation({
    mutationFn: async (period: DvktDebtPeriod) => {
      const { error } = await supabase
        .from('dvkt_debt_periods')
        .delete()
        .eq('id', period.id)
      if (error) throw error
      return period
    },
    onSuccess: (period) => {
      toast.success(`Đã xóa kỳ "${period.label}"`)
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-periods'] })
      queryClient.invalidateQueries({ queryKey: ['dvkt-customer-debts'] })
      setDeletePeriodTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const customerRowsWithTotals = useMemo(() => {
    return customers.map((c) => {
      const perMap = debtMap.get(c.id)
      let totalReceivable = 0
      let totalPaid = 0
      let totalDebt = 0
      const byPeriod: Record<string, { receivable: number; paid: number; debt: number }> = {}
      for (const p of periods) {
        const entry = perMap?.get(p.period_key)
        const receivable = entry?.receivable ?? 0
        const paid = entry?.paid ?? 0
        const debt = receivable - paid
        byPeriod[p.period_key] = { receivable, paid, debt }
        if (isCarryOverPeriod(p.period_key)) {
          totalReceivable += debt
          totalDebt += debt
        } else {
          totalReceivable += receivable
          totalPaid += paid
          totalDebt += debt
        }
      }
      return { customer: c, totalReceivable, totalPaid, totalDebt, byPeriod }
    })
  }, [customers, debtMap, periods])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = customerRowsWithTotals.filter((row) => {
      if (debtFilter === 'has_debt' && row.totalDebt <= 0) return false
      if (debtFilter === 'zero_debt' && row.totalDebt !== 0) return false
      if (!q) return true
      return (
        (row.customer.sheet_no || '').toLowerCase().includes(q) ||
        row.customer.company_name.toLowerCase().includes(q) ||
        row.customer.customer_code.toLowerCase().includes(q)
      )
    })

    if (sortMode === 'debt_desc') {
      return [...list].sort((a, b) => {
        if (b.totalDebt !== a.totalDebt) return b.totalDebt - a.totalDebt
        if (b.totalReceivable !== a.totalReceivable) return b.totalReceivable - a.totalReceivable
        return sortBySheetNo(a.customer, b.customer)
      })
    }
    if (sortMode === 'name_asc') {
      return [...list].sort((a, b) =>
        a.customer.company_name.localeCompare(b.customer.company_name, 'vi')
      )
    }
    return list
  }, [customerRowsWithTotals, search, debtFilter, sortMode])

  const grandTotals = useMemo(() => {
    let totalReceivable = 0
    let totalPaid = 0
    let totalDebt = 0
    const byPeriod: Record<string, { receivable: number; paid: number; debt: number }> = {}
    for (const p of periods) {
      byPeriod[p.period_key] = { receivable: 0, paid: 0, debt: 0 }
    }
    for (const row of filtered) {
      totalReceivable += row.totalReceivable
      totalPaid += row.totalPaid
      totalDebt += row.totalDebt
      for (const p of periods) {
        const cell = row.byPeriod[p.period_key]
        if (!cell) continue
        byPeriod[p.period_key].receivable += cell.receivable
        byPeriod[p.period_key].paid += cell.paid
        byPeriod[p.period_key].debt += cell.debt
      }
    }
    return { totalReceivable, totalPaid, totalDebt, byPeriod }
  }, [filtered, periods])

  const effectivePageSize = pageSize === 0 ? Math.max(1, filtered.length) : pageSize
  const totalPages = Math.max(1, Math.ceil(filtered.length / effectivePageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * effectivePageSize, safePage * effectivePageSize)

  const exportToExcel = () => {
    const rows = filtered.map((row) => {
      const obj: Record<string, string | number> = {
        'No.': row.customer.sheet_no || '',
        'Doanh nghiệp': row.customer.company_name,
        [`Tổng công nợ ${selectedYear} - Phải thu`]: row.totalReceivable,
        [`Tổng công nợ ${selectedYear} - Đã trả`]: row.totalPaid,
        [`Tổng công nợ ${selectedYear} - Dư nợ`]: row.totalDebt
      }
      for (const p of periods) {
        const cell = row.byPeriod[p.period_key] || { receivable: 0, paid: 0, debt: 0 }
        if (isCarryOverPeriod(p.period_key)) {
          obj[p.label] = cell.debt
        } else {
          obj[`${p.label} - Phải thu`] = cell.receivable
          obj[`${p.label} - Đã trả`] = cell.paid
          obj[`${p.label} - Dư nợ`] = cell.debt
        }
      }
      return obj
    })
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, `Cong_No_${selectedYear}`)
    XLSX.writeFile(wb, `Cong_No_DVKT_${selectedYear}_${new Date().toISOString().slice(0, 10)}.xlsx`)
    toast.success(`Đã xuất ${rows.length} khách hàng (năm ${selectedYear}) ra Excel`)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            Công nợ DVKT ({selectedYear})
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi công nợ dịch vụ kế toán năm {selectedYear} ({selectedYear - 1} CÒN, Q1→Q4/{String(selectedYear).slice(-2)}); bấm trực tiếp Phải thu / Đã trả để nhập liệu.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={() => setAddYearOpen(true)}>
            <Plus className="h-4 w-4" />
            Tạo năm mới
          </Button>
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={() => setAddPeriodOpen(true)}>
            <Plus className="h-4 w-4" />
            Thêm kỳ
          </Button>
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={exportToExcel}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* Bộ lọc gọn */}
      <Card>
        <CardContent className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Tìm No., tên doanh nghiệp..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <Select value={String(selectedYear)} onValueChange={handleSelectYear}>
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  Năm {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={debtFilter}
            onValueChange={(v) => {
              setDebtFilter(v as DebtFilter)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả khách hàng</SelectItem>
              <SelectItem value="has_debt">Có dư nợ (&gt; 0)</SelectItem>
              <SelectItem value="zero_debt">Hết nợ (= 0)</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sheet_no">Theo No. (như Sheet)</SelectItem>
              <SelectItem value="debt_desc">Tổng công nợ {selectedYear} cao → thấp</SelectItem>
              <SelectItem value="name_asc">Tên DN (A → Z)</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Bảng Công nợ DVKT */}
      <Card>
        <CardHeader className="py-1.5 px-3 flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xs font-semibold">
            Công nợ DVKT năm {selectedYear} ({filtered.length} doanh nghiệp)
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
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-y border-slate-200 text-[8.5px] text-slate-600 uppercase">
              <tr>
                <th rowSpan={2} className="px-1 py-1 whitespace-nowrap font-semibold border-r border-slate-200 w-6 text-center">
                  No.
                </th>
                <th rowSpan={2} className="px-1 py-1 whitespace-nowrap font-semibold border-r border-slate-200">
                  Doanh nghiệp
                </th>
                <th
                  colSpan={3}
                  className="px-1 py-0.5 text-center whitespace-nowrap font-bold bg-blue-50/60 text-slate-800 border-b border-r border-slate-200"
                >
                  Tổng công nợ {selectedYear}
                </th>
                {periods.map((p) =>
                  isCarryOverPeriod(p.period_key) ? (
                    <th
                      key={p.id}
                      rowSpan={2}
                      className="px-1 py-1 text-center whitespace-nowrap font-semibold border-r border-slate-200 leading-tight"
                    >
                      {p.label}
                    </th>
                  ) : (
                    <th
                      key={p.id}
                      colSpan={3}
                      className="px-1 py-0.5 text-center whitespace-nowrap font-semibold border-b border-r border-slate-200"
                    >
                      <span className="inline-flex items-center gap-0.5">
                        <span>{p.label}</span>
                        {!isDefaultYearPeriod(selectedYear, p.period_key) && (
                          <button
                            type="button"
                            onClick={() => setDeletePeriodTarget(p)}
                            title={`Xóa kỳ ${p.label}`}
                            className="text-slate-400 hover:text-red-600 p-0.5 rounded"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </span>
                    </th>
                  )
                )}
                <th
                  rowSpan={2}
                  className="px-1 py-1 text-center whitespace-nowrap font-semibold w-7"
                >
                  Xóa
                </th>
              </tr>
              <tr>
                <PeriodSubHeaders highlight />
                {periods.map((p) =>
                  isCarryOverPeriod(p.period_key) ? null : <PeriodSubHeaders key={p.id} />
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[8px] leading-tight">
              {/* Dòng TỔNG CỘNG */}
              <tr className="bg-slate-50/90 font-semibold border-b border-slate-200">
                <td className="px-1 py-1 text-center text-slate-500 border-r border-slate-200">—</td>
                <td className="px-1 py-1 text-slate-900 uppercase whitespace-nowrap border-r border-slate-200">
                  TỔNG CỘNG
                </td>
                <PeriodTotalCells
                  receivable={grandTotals.totalReceivable}
                  paid={grandTotals.totalPaid}
                  debt={grandTotals.totalDebt}
                  highlight
                />
                {periods.map((p) => {
                  const t = grandTotals.byPeriod[p.period_key] || { receivable: 0, paid: 0, debt: 0 }
                  if (isCarryOverPeriod(p.period_key)) {
                    return (
                      <td
                        key={p.id}
                        className="px-1 py-1 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap border-r border-slate-200"
                      >
                        {formatPlainMoney(t.debt)}
                      </td>
                    )
                  }
                  return (
                    <PeriodTotalCells
                      key={p.id}
                      receivable={t.receivable}
                      paid={t.paid}
                      debt={t.debt}
                    />
                  )
                })}
                <td className="px-1 py-1 text-center text-slate-400">—</td>
              </tr>

              {loadingCustomers ? (
                <tr>
                  <td
                    colSpan={
                      6 +
                      periods.reduce((s, p) => s + (isCarryOverPeriod(p.period_key) ? 1 : 3), 0)
                    }
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Đang tải dữ liệu công nợ DVKT...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      6 +
                      periods.reduce((s, p) => s + (isCarryOverPeriod(p.period_key) ? 1 : 3), 0)
                    }
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Không có khách hàng phù hợp điều kiện lọc
                  </td>
                </tr>
              ) : (
                paginated.map((row) => {
                  const c = row.customer
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-1 py-0.5 text-center font-mono text-slate-600 whitespace-nowrap border-r border-slate-100">
                        {c.sheet_no || '—'}
                      </td>
                      <td className="px-1 py-0.5 whitespace-nowrap border-r border-slate-100 max-w-[115px] truncate">
                        <button
                          type="button"
                          title={c.company_name}
                          onClick={() => navigate(`/customers/${c.id}`)}
                          className="inline-flex items-center gap-1 text-left font-semibold text-[8.5px] text-slate-900 hover:text-primary max-w-full truncate"
                        >
                          <Building className="h-2.5 w-2.5 text-slate-400 shrink-0" />
                          <span className="truncate">{c.company_name}</span>
                        </button>
                      </td>
                      <td className="px-0.5 py-0.5 text-right font-mono tabular-nums text-slate-800 bg-blue-50/20 whitespace-nowrap border-r border-slate-100">
                        {formatPlainMoney(row.totalReceivable)}
                      </td>
                      <td className="px-0.5 py-0.5 text-right font-mono tabular-nums text-emerald-700 bg-blue-50/20 whitespace-nowrap border-r border-slate-100">
                        {formatPlainMoney(row.totalPaid)}
                      </td>
                      <td
                        className={`px-0.5 py-0.5 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-blue-50/40 border-r border-slate-200 ${
                          row.totalDebt > 0
                            ? 'text-amber-700'
                            : row.totalDebt < 0
                              ? 'text-blue-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {formatPlainMoney(row.totalDebt)}
                      </td>
                      {periods.map((p) => {
                        const cell = row.byPeriod[p.period_key] || {
                          receivable: 0,
                          paid: 0,
                          debt: 0
                        }
                        if (isCarryOverPeriod(p.period_key)) {
                          return (
                            <td
                              key={`${c.id}-${p.period_key}`}
                              className={`px-0.5 py-0.5 whitespace-nowrap border-r border-slate-200 ${
                                cell.debt > 0
                                  ? 'bg-amber-50/40'
                                  : cell.debt < 0
                                    ? 'bg-blue-50/40'
                                    : ''
                              }`}
                            >
                              <InlineDebtMoneyCell
                                amount={cell.debt}
                                mutedZero
                                onSave={(val) =>
                                  upsertDebtMutation.mutate({
                                    customerId: c.id,
                                    periodKey: p.period_key,
                                    receivable: val,
                                    paid: 0
                                  })
                                }
                              />
                            </td>
                          )
                        }
                        return (
                          <PeriodDataCells
                            key={`${c.id}-${p.period_key}`}
                            receivable={cell.receivable}
                            paid={cell.paid}
                            debt={cell.debt}
                            onSaveReceivable={(val) =>
                              upsertDebtMutation.mutate({
                                customerId: c.id,
                                periodKey: p.period_key,
                                receivable: val,
                                paid: cell.paid
                              })
                            }
                            onSavePaid={(val) =>
                              upsertDebtMutation.mutate({
                                customerId: c.id,
                                periodKey: p.period_key,
                                receivable: cell.receivable,
                                paid: val
                              })
                            }
                          />
                        )
                      })}
                      <td className="px-0.5 py-0.5 text-center whitespace-nowrap">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-4 w-4"
                          title={`Xóa công nợ năm ${selectedYear}`}
                          onClick={() => setDeleteCustomerTarget(c)}
                        >
                          <Trash2 className="h-2.5 w-2.5 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 text-xs text-slate-500">
              <span>
                Trang {safePage} / {totalPages} (tổng {filtered.length} khách hàng)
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
        </CardContent>
      </Card>

      {/* Dialog Tạo năm công nợ mới */}
      <Dialog open={addYearOpen} onOpenChange={setAddYearOpen}>
        <DialogContent className="max-w-sm p-4 gap-3">
          <DialogHeader>
            <DialogTitle className="text-base">Tạo bảng công nợ năm mới</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              createYearMutation.mutate(Number(newYearInput))
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label className="text-xs">Năm theo dõi (tự tạo cột năm trước CÒN + Q1→Q4)</Label>
              <Input
                required
                type="number"
                min={2020}
                max={2100}
                className="h-8 text-xs"
                value={newYearInput}
                onChange={(e) => setNewYearInput(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setAddYearOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={createYearMutation.isPending}>
                {createYearMutation.isPending ? 'Đang tạo...' : 'Tạo năm'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Thêm kỳ công nợ trong năm */}
      <Dialog open={addPeriodOpen} onOpenChange={setAddPeriodOpen}>
        <DialogContent className="max-w-sm p-4 gap-3">
          <DialogHeader>
            <DialogTitle className="text-base">Thêm kỳ trong năm {selectedYear}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              addPeriodMutation.mutate()
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label className="text-xs">Tên kỳ (VD: Bổ sung Q4, Quyết toán năm...)</Label>
              <Input
                required
                className="h-8 text-xs"
                placeholder="VD: Quyết toán"
                value={newPeriodLabel}
                onChange={(e) => setNewPeriodLabel(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setAddPeriodOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={addPeriodMutation.isPending}>
                {addPeriodMutation.isPending ? 'Đang lưu...' : 'Thêm kỳ'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteCustomerTarget)}
        onOpenChange={(o) => !o && setDeleteCustomerTarget(null)}
        title={`Xác nhận xóa công nợ năm ${selectedYear}`}
        description={`Bạn có chắc muốn xóa toàn bộ số liệu công nợ năm ${selectedYear} của "${deleteCustomerTarget?.company_name}"? Thông tin doanh nghiệp trong menu Khách hàng vẫn được giữ nguyên.`}
        confirmText="Xóa số liệu"
        loading={deleteCustomerDebtMutation.isPending}
        onConfirm={() => deleteCustomerTarget && deleteCustomerDebtMutation.mutate(deleteCustomerTarget)}
      />

      <ConfirmDialog
        open={Boolean(deletePeriodTarget)}
        onOpenChange={(o) => !o && setDeletePeriodTarget(null)}
        title="Xác nhận xóa kỳ công nợ"
        description={`Bạn có chắc muốn xóa kỳ "${deletePeriodTarget?.label}" và toàn bộ số liệu của kỳ này?`}
        confirmText="Xóa kỳ"
        loading={deletePeriodMutation.isPending}
        onConfirm={() => deletePeriodTarget && deletePeriodMutation.mutate(deletePeriodTarget)}
      />
    </div>
  )
}

function PeriodSubHeaders({ highlight }: { highlight?: boolean }) {
  const bg = highlight ? 'bg-blue-50/50' : ''
  return (
    <>
      <th className={`px-0.5 py-0.5 text-right whitespace-nowrap font-medium border-r border-slate-100 text-[7.5px] ${bg}`}>
        Phải thu
      </th>
      <th className={`px-0.5 py-0.5 text-right whitespace-nowrap font-medium border-r border-slate-100 text-[7.5px] ${bg}`}>
        Đã trả
      </th>
      <th className={`px-0.5 py-0.5 text-right whitespace-nowrap font-semibold border-r border-slate-200 text-[7.5px] ${bg}`}>
        Dư nợ
      </th>
    </>
  )
}

function PeriodTotalCells({
  receivable,
  paid,
  debt,
  highlight
}: {
  receivable: number
  paid: number
  debt: number
  highlight?: boolean
}) {
  const bg = highlight ? 'bg-blue-50/40 font-bold' : ''
  return (
    <>
      <td className={`px-0.5 py-1 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap border-r border-slate-100 ${bg}`}>
        {formatPlainMoney(receivable)}
      </td>
      <td className={`px-0.5 py-1 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap border-r border-slate-100 ${bg}`}>
        {formatPlainMoney(paid)}
      </td>
      <td className={`px-0.5 py-1 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap border-r border-slate-200 ${bg}`}>
        {formatPlainMoney(debt)}
      </td>
    </>
  )
}

function PeriodDataCells({
  receivable,
  paid,
  debt,
  onSaveReceivable,
  onSavePaid
}: {
  receivable: number
  paid: number
  debt: number
  onSaveReceivable: (val: number) => void
  onSavePaid: (val: number) => void
}) {
  return (
    <>
      <td className="px-0 py-0.5 whitespace-nowrap border-r border-slate-100">
        <InlineDebtMoneyCell amount={receivable} mutedZero onSave={onSaveReceivable} />
      </td>
      <td className="px-0 py-0.5 whitespace-nowrap border-r border-slate-100">
        <InlineDebtMoneyCell amount={paid} mutedZero onSave={onSavePaid} />
      </td>
      <td
        className={`px-0.5 py-0.5 text-right font-mono tabular-nums whitespace-nowrap border-r border-slate-200 ${
          debt > 0
            ? 'font-semibold text-amber-700 bg-amber-50/40'
            : debt < 0
              ? 'font-semibold text-blue-700 bg-blue-50/40'
              : 'text-emerald-700 bg-emerald-50/30'
        }`}
      >
        {formatPlainMoney(debt)}
      </td>
    </>
  )
}
