import { useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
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
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { MultiSelectFilter } from '@/components/common/MultiSelectFilter'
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
import type { DvktDebtEnterprise, DvktDebtPeriod, DvktEnterpriseDebt } from '@/types/database'

type SortMode = 'sheet_no' | 'receivable_desc' | 'debt_desc' | 'name_asc'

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

function InlineEnterpriseTextCell({
  value,
  placeholder,
  autoFocusEdit,
  className,
  onSave
}: {
  value: string
  placeholder?: string
  autoFocusEdit?: boolean
  className?: string
  onSave: (nextValue: string) => void
}) {
  const [editing, setEditing] = useState(Boolean(autoFocusEdit))
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  useEffect(() => {
    if (autoFocusEdit) setEditing(true)
  }, [autoFocusEdit])

  const commit = () => {
    setEditing(false)
    const trimmed = draft.trim()
    if (trimmed !== value.trim()) {
      onSave(trimmed)
    }
  }

  if (editing) {
    return (
      <input
        type="text"
        autoFocus
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'Escape') {
            setDraft(value)
            setEditing(false)
          }
        }}
        className={`h-[20px] w-full rounded border border-primary bg-white px-1 text-[8.5px] text-slate-900 focus:outline-none ${className || ''}`}
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      title={value || placeholder}
      className={`h-[20px] w-full rounded border border-transparent px-1 text-left hover:border-slate-200 hover:bg-white truncate ${
        value ? 'text-slate-900 font-semibold' : 'text-slate-400 italic font-normal'
      } ${className || ''}`}
    >
      {value || placeholder || '—'}
    </button>
  )
}

export function FinancePage() {
  const queryClient = useQueryClient()
  const currentYear = new Date().getFullYear()

  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
  const [search, setSearch] = useState('')
  const [debtFilters, setDebtFilters] = useState<string[]>([])
  const [sortMode, setSortMode] = useState<SortMode>('sheet_no')
  const [pageSize, setPageSize] = useState<number>(50)
  const [page, setPage] = useState(1)

  const [newRowFocusId, setNewRowFocusId] = useState<string | null>(null)
  const [pinnedNewIds, setPinnedNewIds] = useState<string[]>([])
  const [addYearOpen, setAddYearOpen] = useState(false)
  const [newYearInput, setNewYearInput] = useState(String(currentYear + 1))
  const [deleteEnterpriseTarget, setDeleteEnterpriseTarget] = useState<DvktDebtEnterprise | null>(null)
  const [deletePeriodTarget, setDeletePeriodTarget] = useState<DvktDebtPeriod | null>(null)

  const { data: allEnterprises = [], isLoading: loadingEnterprises } = useQuery({
    queryKey: ['dvkt-debt-enterprises'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dvkt_debt_enterprises')
        .select('*')
        .order('row_order', { ascending: true })
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data || []) as DvktDebtEnterprise[]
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
    queryKey: ['dvkt-enterprise-debts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('dvkt_enterprise_debts').select('*')
      if (error) throw error
      return data as DvktEnterpriseDebt[]
    }
  })

  const yearOptions = useMemo(() => {
    const s = new Set<number>([currentYear, currentYear + 1])
    for (const p of allPeriods) {
      if (p.debt_year) s.add(p.debt_year)
    }
    for (const e of allEnterprises) {
      if (e.debt_year) s.add(e.debt_year)
    }
    return Array.from(s).sort((a, b) => b - a)
  }, [allPeriods, allEnterprises, currentYear])

  const periods = useMemo(
    () => allPeriods.filter((p) => p.debt_year === selectedYear),
    [allPeriods, selectedYear]
  )

  const yearEnterprises = useMemo(
    () => allEnterprises.filter((e) => e.debt_year === selectedYear),
    [allEnterprises, selectedYear]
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
    setPinnedNewIds([])
    setNewRowFocusId(null)
    if (!exists) {
      createYearMutation.mutate(yr)
    } else {
      setSelectedYear(yr)
      setPage(1)
    }
  }

  const addEnterpriseMutation = useMutation({
    mutationFn: async () => {
      const minOrder = yearEnterprises.reduce((m, e) => Math.min(m, e.row_order), 0)

      const { data, error } = await supabase
        .from('dvkt_debt_enterprises')
        .insert({
          debt_year: selectedYear,
          sheet_no: String(yearEnterprises.length + 1),
          company_name: '',
          row_order: minOrder - 1
        })
        .select()
        .single()
      if (error) throw error
      return data as DvktDebtEnterprise
    },
    onSuccess: (created) => {
      setPage(1)
      setDebtFilters([])
      setSearch('')
      setPinnedNewIds((prev) => [created.id, ...prev])
      setNewRowFocusId(created.id)
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-enterprises'] })
      toast.success('Đã thêm dòng mới — nhập tên Doanh nghiệp và số tiền trực tiếp trên bảng')
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const updateEnterpriseMutation = useMutation({
    mutationFn: async ({
      id,
      patch
    }: {
      id: string
      patch: Partial<Pick<DvktDebtEnterprise, 'sheet_no' | 'company_name'>>
    }) => {
      const { error } = await supabase.from('dvkt_debt_enterprises').update(patch).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-enterprises'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const debtMap = useMemo(() => {
    const map = new Map<string, Map<string, { receivable: number; paid: number }>>()
    for (const r of debtRows) {
      let inner = map.get(r.enterprise_id)
      if (!inner) {
        inner = new Map()
        map.set(r.enterprise_id, inner)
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
      enterpriseId,
      periodKey,
      receivable,
      paid
    }: {
      enterpriseId: string
      periodKey: string
      receivable: number
      paid: number
    }) => {
      const { error } = await supabase.from('dvkt_enterprise_debts').upsert(
        {
          enterprise_id: enterpriseId,
          period_key: periodKey,
          receivable_amount: receivable,
          paid_amount: paid
        },
        { onConflict: 'enterprise_id,period_key' }
      )
      if (error) throw error

      const { error: seqErr } = await supabase.rpc('resequence_dvkt_enterprises_by_receivable', {
        p_debt_year: selectedYear
      })
      if (seqErr) throw seqErr
    },
    onSuccess: (_data, variables) => {
      setPinnedNewIds((prev) => prev.filter((id) => id !== variables.enterpriseId))
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-enterprises'] })
      queryClient.invalidateQueries({ queryKey: ['dvkt-enterprise-debts'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-dvkt-debts'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteEnterpriseMutation = useMutation({
    mutationFn: async (ent: DvktDebtEnterprise) => {
      const { error } = await supabase.from('dvkt_debt_enterprises').delete().eq('id', ent.id)
      if (error) throw error
      const { error: seqErr } = await supabase.rpc('resequence_dvkt_enterprises_by_receivable', {
        p_debt_year: ent.debt_year
      })
      if (seqErr) throw seqErr
      return ent
    },
    onSuccess: (ent) => {
      toast.success(`Đã xóa dòng "${ent.company_name || ent.sheet_no || 'Doanh nghiệp'}"`)
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-enterprises'] })
      queryClient.invalidateQueries({ queryKey: ['dvkt-enterprise-debts'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-dvkt-debts'] })
      setDeleteEnterpriseTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deletePeriodMutation = useMutation({
    mutationFn: async (period: DvktDebtPeriod) => {
      const { error } = await supabase.from('dvkt_debt_periods').delete().eq('id', period.id)
      if (error) throw error
      return period
    },
    onSuccess: (period) => {
      toast.success(`Đã xóa kỳ "${period.label}"`)
      queryClient.invalidateQueries({ queryKey: ['dvkt-debt-periods'] })
      queryClient.invalidateQueries({ queryKey: ['dvkt-enterprise-debts'] })
      setDeletePeriodTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const enterpriseRowsWithTotals = useMemo(() => {
    return yearEnterprises.map((e) => {
      const perMap = debtMap.get(e.id)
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
      return { enterprise: e, totalReceivable, totalPaid, totalDebt, byPeriod }
    })
  }, [yearEnterprises, debtMap, periods])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const pinnedIndex = new Map<string, number>()
    pinnedNewIds.forEach((id, idx) => pinnedIndex.set(id, idx))

    const debtSet = new Set(debtFilters)
    const list = enterpriseRowsWithTotals.filter((row) => {
      if (pinnedIndex.has(row.enterprise.id) || !row.enterprise.company_name.trim()) {
        return !q || (row.enterprise.sheet_no || '').toLowerCase().includes(q) || row.enterprise.company_name.toLowerCase().includes(q)
      }
      if (debtSet.size > 0) {
        const matchDebt =
          (debtSet.has('has_debt') && row.totalDebt > 0) ||
          (debtSet.has('zero_debt') && row.totalDebt === 0)
        if (!matchDebt) return false
      }
      if (!q) return true
      return (
        (row.enterprise.sheet_no || '').toLowerCase().includes(q) ||
        row.enterprise.company_name.toLowerCase().includes(q)
      )
    })

    const sorted = [...list].sort((a, b) => {
      const pinA = pinnedIndex.has(a.enterprise.id)
      const pinB = pinnedIndex.has(b.enterprise.id)
      if (pinA && !pinB) return -1
      if (!pinA && pinB) return 1
      if (pinA && pinB) return pinnedIndex.get(a.enterprise.id)! - pinnedIndex.get(b.enterprise.id)!

      if (sortMode === 'receivable_desc') {
        if (b.totalReceivable !== a.totalReceivable) return b.totalReceivable - a.totalReceivable
        if (b.totalDebt !== a.totalDebt) return b.totalDebt - a.totalDebt
      } else if (sortMode === 'debt_desc') {
        if (b.totalDebt !== a.totalDebt) return b.totalDebt - a.totalDebt
        if (b.totalReceivable !== a.totalReceivable) return b.totalReceivable - a.totalReceivable
      } else if (sortMode === 'name_asc') {
        return a.enterprise.company_name.localeCompare(b.enterprise.company_name, 'vi')
      }

      return a.enterprise.row_order - b.enterprise.row_order
    })

    return sorted
  }, [enterpriseRowsWithTotals, search, debtFilters, sortMode, pinnedNewIds])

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
        'No.': row.enterprise.sheet_no || '',
        'Doanh nghiệp': row.enterprise.company_name,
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
    toast.success(`Đã xuất ${rows.length} doanh nghiệp (năm ${selectedYear}) ra Excel`)
  }

  return (
    <div className="flex flex-col gap-2 lg:h-[calc(100vh-6.5rem)] lg:overflow-hidden">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            Công nợ DVKT ({selectedYear})
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi công nợ dịch vụ kế toán năm {selectedYear} ({selectedYear - 1} CÒN, Q1→Q4/{String(selectedYear).slice(-2)}); bấm trực tiếp Doanh nghiệp, Phải thu hoặc Đã trả để nhập liệu.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            className="whitespace-nowrap"
            disabled={addEnterpriseMutation.isPending}
            onClick={() => addEnterpriseMutation.mutate()}
          >
            <Plus className="h-4 w-4" />
            Thêm Doanh nghiệp
          </Button>
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={() => setAddYearOpen(true)}>
            <Plus className="h-4 w-4" />
            Tạo năm mới
          </Button>
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={exportToExcel}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* Bộ lọc gọn */}
      <Card className="shrink-0 relative z-30">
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
          <MultiSelectFilter
            values={debtFilters}
            onChange={(next) => {
              setDebtFilters(next)
              setPage(1)
            }}
            allLabel="Tất cả doanh nghiệp"
            pluralLabel="Công nợ"
            options={[
              { value: 'has_debt', label: 'Có dư nợ (> 0)' },
              { value: 'zero_debt', label: 'Hết nợ (= 0)' }
            ]}
          />
          <Select value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sheet_no">Theo No. (Phải thu lớn → nhỏ)</SelectItem>
              <SelectItem value="receivable_desc">Phải thu {selectedYear} lớn → nhỏ</SelectItem>
              <SelectItem value="debt_desc">Dư nợ {selectedYear} cao → thấp</SelectItem>
              <SelectItem value="name_asc">Tên DN (A → Z)</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Bảng Công nợ DVKT */}
      <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row flex-wrap items-center justify-between gap-2">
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
        <CardContent className="p-0 max-h-[70vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
          <table className="w-full text-left border-separate border-spacing-0">
            <thead className="text-[8.5px] text-slate-600 uppercase">
              <tr>
                <th
                  rowSpan={2}
                  className="sticky top-0 z-20 bg-slate-50 px-1 py-1 whitespace-nowrap font-semibold border-b border-r border-slate-200 w-7 text-center"
                >
                  No.
                </th>
                <th
                  rowSpan={2}
                  className="sticky top-0 z-20 bg-slate-50 px-1 py-1 whitespace-nowrap font-semibold border-b border-r border-slate-200 min-w-[130px]"
                >
                  Doanh nghiệp
                </th>
                <th
                  colSpan={3}
                  className="sticky top-0 z-20 h-6 px-1 py-0.5 text-center whitespace-nowrap font-bold bg-blue-50 text-slate-800 border-b border-r border-slate-200"
                >
                  Tổng công nợ {selectedYear}
                </th>
                {periods.map((p) =>
                  isCarryOverPeriod(p.period_key) ? (
                    <th
                      key={p.id}
                      rowSpan={2}
                      className="sticky top-0 z-20 bg-slate-50 px-1 py-1 text-center whitespace-nowrap font-semibold border-b border-r border-slate-200 leading-tight"
                    >
                      {p.label}
                    </th>
                  ) : (
                    <th
                      key={p.id}
                      colSpan={3}
                      className="sticky top-0 z-20 h-6 bg-slate-50 px-1 py-0.5 text-center whitespace-nowrap font-semibold border-b border-r border-slate-200"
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
                  className="sticky top-0 z-20 bg-slate-50 px-1 py-1 text-center whitespace-nowrap font-semibold border-b border-slate-200 w-7"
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
            <tbody className="text-[8px] leading-tight [&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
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

              {loadingEnterprises ? (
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
                    Chưa có doanh nghiệp nào. Bấm "Thêm Doanh nghiệp" để thêm dòng mới.
                  </td>
                </tr>
              ) : (
                paginated.map((row) => {
                  const ent = row.enterprise
                  return (
                    <tr key={ent.id} className="hover:bg-slate-50/70">
                      <td className="px-0.5 py-0.5 border-r border-slate-100 w-8">
                        <InlineEnterpriseTextCell
                          value={ent.sheet_no || ''}
                          placeholder="No."
                          className="text-center font-mono text-[8.5px] text-slate-600"
                          onSave={(val) =>
                            updateEnterpriseMutation.mutate({
                              id: ent.id,
                              patch: { sheet_no: val || null }
                            })
                          }
                        />
                      </td>
                      <td className="px-0.5 py-0.5 border-r border-slate-100 max-w-[155px]">
                        <InlineEnterpriseTextCell
                          value={ent.company_name}
                          placeholder="Nhập tên doanh nghiệp..."
                          autoFocusEdit={newRowFocusId === ent.id}
                          className="text-[8.5px]"
                          onSave={(val) => {
                            if (newRowFocusId === ent.id) setNewRowFocusId(null)
                            updateEnterpriseMutation.mutate({
                              id: ent.id,
                              patch: { company_name: val }
                            })
                          }}
                        />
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
                              key={`${ent.id}-${p.period_key}`}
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
                                    enterpriseId: ent.id,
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
                            key={`${ent.id}-${p.period_key}`}
                            receivable={cell.receivable}
                            paid={cell.paid}
                            debt={cell.debt}
                            onSaveReceivable={(val) =>
                              upsertDebtMutation.mutate({
                                enterpriseId: ent.id,
                                periodKey: p.period_key,
                                receivable: val,
                                paid: cell.paid
                              })
                            }
                            onSavePaid={(val) =>
                              upsertDebtMutation.mutate({
                                enterpriseId: ent.id,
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
                          title={`Xóa dòng công nợ năm ${selectedYear}`}
                          onClick={() => setDeleteEnterpriseTarget(ent)}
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

      <ConfirmDialog
        open={Boolean(deleteEnterpriseTarget)}
        onOpenChange={(o) => !o && setDeleteEnterpriseTarget(null)}
        title={`Xác nhận xóa công nợ năm ${selectedYear}`}
        description={`Bạn có chắc muốn xóa dòng "${
          deleteEnterpriseTarget?.company_name || deleteEnterpriseTarget?.sheet_no || 'Doanh nghiệp mới'
        }" và toàn bộ số liệu công nợ năm ${selectedYear} của dòng này?`}
        confirmText="Xóa dòng"
        loading={deleteEnterpriseMutation.isPending}
        onConfirm={() => deleteEnterpriseTarget && deleteEnterpriseMutation.mutate(deleteEnterpriseTarget)}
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
  const bg = highlight ? 'bg-blue-50' : 'bg-slate-50'
  return (
    <>
      <th className={`sticky top-6 z-20 px-0.5 py-0.5 text-right whitespace-nowrap font-medium border-b border-r border-slate-200 text-[7.5px] ${bg}`}>
        Phải thu
      </th>
      <th className={`sticky top-6 z-20 px-0.5 py-0.5 text-right whitespace-nowrap font-medium border-b border-r border-slate-200 text-[7.5px] ${bg}`}>
        Đã trả
      </th>
      <th className={`sticky top-6 z-20 px-0.5 py-0.5 text-right whitespace-nowrap font-semibold border-b border-r border-slate-200 text-[7.5px] ${bg}`}>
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
