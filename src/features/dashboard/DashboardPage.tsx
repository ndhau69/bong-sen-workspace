import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowUpRight,
  TrendingUp,
  HandCoins,
  Wallet
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
  PieChart,
  Pie
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { Permissions } from '@/lib/permissions'
import { formatCurrency, formatDate, getShortStaffName } from '@/lib/formatters'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type {
  CasePillOption,
  Customer,
  CustomerPicOption,
  DvktDebtEnterprise,
  DvktDebtPeriod,
  DvktEnterpriseDebt,
  ServiceCase
} from '@/types/database'

const CHART_COLORS = ['#2563EB', '#10B981', '#8B5CF6', '#F59E0B', '#0EA5E9', '#EC4899', '#14B8A6', '#64748B']

const PASTEL_TO_ACCENT: Record<string, string> = {
  '#bbf7d0': '#10B981',
  '#bae6fd': '#0EA5E9',
  '#fef08a': '#F59E0B',
  '#e9d5ff': '#8B5CF6',
  '#fed7aa': '#F97316',
  '#fca5a5': '#EF4444',
  '#e2e8f0': '#94A3B8',
  '#ccfbf1': '#14B8A6',
  '#c7d2fe': '#6366F1'
}

interface DonutDatum {
  name: string
  value: number
  color: string
}

function resolvePillChartColor(option: CasePillOption | undefined, fallbackColor: string): string {
  if (!option) return fallbackColor
  const bg = (option.bg_color || '').trim().toLowerCase()
  if (PASTEL_TO_ACCENT[bg]) return PASTEL_TO_ACCENT[bg]
  if (bg && option.text_color?.toLowerCase() === '#ffffff') return option.bg_color
  if (option.text_color && option.text_color.toLowerCase() !== '#ffffff') return option.text_color
  return option.bg_color || fallbackColor
}

function getPaymentSliceColor(
  label: string,
  idx: number,
  optionMap: Map<string, CasePillOption>
): string {
  const opt = optionMap.get(label)
  if (opt) return resolvePillChartColor(opt, CHART_COLORS[idx % CHART_COLORS.length])
  const s = label.toLowerCase()
  if (s.includes('đã thanh toán')) return '#10B981'
  if (s.includes('chưa thanh toán')) return '#EF4444'
  return CHART_COLORS[idx % CHART_COLORS.length]
}

function getFilingSliceColor(
  label: string,
  idx: number,
  optionMap: Map<string, CasePillOption>
): string {
  const opt = optionMap.get(label)
  if (opt) return resolvePillChartColor(opt, CHART_COLORS[idx % CHART_COLORS.length])
  const s = label.toLowerCase()
  if (s.includes('hoàn tất')) return '#10B981'
  if (s.includes('đã nộp')) return '#0EA5E9'
  if (s.includes('mới nhận') || s.includes('mới nộp')) return '#F59E0B'
  if (s.includes('gửi kh') || s.includes('ký')) return '#8B5CF6'
  if (s.includes('đang soạn')) return '#F97316'
  if (s.includes('confirm') || s.includes('chờ')) return '#EF4444'
  if (s.includes('hủy') || s.includes('huỷ')) return '#94A3B8'
  return CHART_COLORS[idx % CHART_COLORS.length]
}

function isCancelledCase(c: Pick<ServiceCase, 'filing_status' | 'kanban_status'>): boolean {
  if (c.kanban_status === 'cancelled') return true
  const fs = (c.filing_status || '').trim().toLowerCase()
  return fs === 'hủy' || fs === 'huỷ'
}

function isTerminalCase(c: Pick<ServiceCase, 'filing_status' | 'kanban_status'>): boolean {
  if (c.kanban_status === 'completed' || c.kanban_status === 'cancelled') return true
  const fs = (c.filing_status || '').trim().toLowerCase()
  return fs === 'hoàn tất' || fs === 'hủy' || fs === 'huỷ'
}

function formatCompactMillions(value: number): string {
  if (!value) return '0'
  if (Math.abs(value) >= 1_000_000) {
    const tr = Number((value / 1_000_000).toFixed(1))
    return `${tr}tr`
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)}k`
  }
  return new Intl.NumberFormat('vi-VN').format(value)
}

function YearFilterSelect({
  value,
  onChange,
  years,
  includeAll = false
}: {
  value: string
  onChange: (val: string) => void
  years: number[]
  includeAll?: boolean
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-6 w-auto min-w-[82px] whitespace-nowrap gap-1 px-2 text-[11px] font-medium bg-white">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {includeAll && (
          <SelectItem value="all" className="text-[11px]">
            Tất cả năm
          </SelectItem>
        )}
        {years.map((y) => (
          <SelectItem key={y} value={String(y)} className="text-[11px]">
            Năm {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function DonutChartCardBody({
  data,
  centerLabel,
  unitLabel = 'hồ sơ',
  emptyText = 'Chưa có dữ liệu'
}: {
  data: DonutDatum[]
  centerLabel: string
  unitLabel?: string
  emptyText?: string
}) {
  const total = data.reduce((sum, d) => sum + d.value, 0)

  if (total === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400">
        {emptyText}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-[112px] h-[112px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={34}
              outerRadius={51}
              paddingAngle={3}
              cornerRadius={4}
              stroke="none"
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip formatter={(val: number) => [`${val} ${unitLabel}`, 'Số lượng']} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-base font-medium leading-none text-slate-700 dark:text-slate-200 tabular-nums">
            {total}
          </span>
          <span className="text-[10px] font-normal text-slate-400 mt-0.5">{centerLabel}</span>
        </div>
      </div>

      <div className="w-full space-y-1.5">
        {data.map((item) => {
          const pct = Math.round((item.value / total) * 100)
          return (
            <div key={item.name} className="flex items-start justify-between gap-2 text-[11px] font-normal">
              <div className="flex items-start gap-1.5 min-w-0">
                <span
                  className="h-2 w-2 rounded-full shrink-0 mt-1"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-slate-600 dark:text-slate-300 leading-snug break-words">
                  {item.name}
                </span>
              </div>
              <div className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {item.value} ({pct}%)
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const canViewFinance = Permissions.canViewFinance(profile?.role)

  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonthPrefix = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const currentMonthLabel = `${String(now.getMonth() + 1).padStart(2, '0')}/${currentYear}`

  // Bộ lọc năm độc lập (tổng quan + trực tiếp trên từng biểu đồ/bảng theo thời gian, mặc định năm hiện tại)
  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
  const [dvktQuarterYear, setDvktQuarterYear] = useState<number>(currentYear)
  const [otherQuarterYear, setOtherQuarterYear] = useState<number>(currentYear)
  const [topDebtYear, setTopDebtYear] = useState<number>(currentYear)
  const [serviceYear, setServiceYear] = useState<string>(String(currentYear))

  const { data: customers = [] } = useQuery({
    queryKey: ['dashboard-customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, operating_status, pic_name')
        .is('deleted_at', null)
      if (error) throw error
      return (data || []) as Pick<Customer, 'id' | 'operating_status' | 'pic_name'>[]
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
      return (data || []) as CustomerPicOption[]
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
      return (data || []) as CasePillOption[]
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
      return (data || []) as CasePillOption[]
    }
  })

  const { data: cases = [] } = useQuery({
    queryKey: ['dashboard-cases'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_cases')
        .select(
          'id, company_name_display, service_type_label, procedure_name, received_date, intermediary_price, info_sender, filing_status, payment_status, kanban_status, assigned_staff_id, customer:customers(company_name), service:services(name), assigned_staff:profiles!service_cases_assigned_staff_id_fkey(id, full_name, employee_code)'
        )
      if (error) throw error
      return (data || []) as unknown as ServiceCase[]
    }
  })

  const { data: dvktData } = useQuery({
    queryKey: ['dashboard-dvkt-debts'],
    enabled: canViewFinance,
    queryFn: async () => {
      const [entRes, perRes, debtRes] = await Promise.all([
        supabase.from('dvkt_debt_enterprises').select('id, company_name, sheet_no, debt_year'),
        supabase
          .from('dvkt_debt_periods')
          .select('period_key, label, debt_year, sort_order, is_active')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase.from('dvkt_enterprise_debts').select('enterprise_id, period_key, receivable_amount, paid_amount')
      ])
      if (entRes.error) throw entRes.error
      if (perRes.error) throw perRes.error
      if (debtRes.error) throw debtRes.error
      return {
        enterprises: (entRes.data || []) as Pick<
          DvktDebtEnterprise,
          'id' | 'company_name' | 'sheet_no' | 'debt_year'
        >[],
        periods: (perRes.data || []) as Pick<
          DvktDebtPeriod,
          'period_key' | 'label' | 'debt_year' | 'sort_order' | 'is_active'
        >[],
        debts: (debtRes.data || []) as Pick<
          DvktEnterpriseDebt,
          'enterprise_id' | 'period_key' | 'receivable_amount' | 'paid_amount'
        >[]
      }
    }
  })

  const yearOptions = useMemo(() => {
    const years = new Set<number>([currentYear])
    for (const c of cases) {
      const y = Number((c.received_date || '').slice(0, 4))
      if (Number.isInteger(y) && y >= 2020) years.add(y)
    }
    if (dvktData) {
      for (const p of dvktData.periods) {
        if (p.debt_year) years.add(p.debt_year)
      }
      for (const e of dvktData.enterprises) {
        if (e.debt_year) years.add(e.debt_year)
      }
    }
    return Array.from(years).sort((a, b) => b - a)
  }, [cases, dvktData, currentYear])

  const customerStats = useMemo(() => {
    let active = 0
    let inactive = 0
    for (const c of customers) {
      if ((c.operating_status || '').trim() === 'Đang hoạt động') {
        active += 1
      } else {
        inactive += 1
      }
    }
    return {
      total: customers.length,
      active,
      inactive
    }
  }, [customers])

  const customersByPic = useMemo(() => {
    const colorMap = new Map<string, string>()
    for (const p of picOptions) {
      colorMap.set(p.name, p.color || '#2563EB')
    }
    const map = new Map<string, number>()
    for (const c of customers) {
      const pic = (c.pic_name || '').trim() || 'Chưa gán PIC'
      map.set(pic, (map.get(pic) || 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, value], i) => ({
        name,
        value,
        color:
          name === 'Chưa gán PIC'
            ? '#94A3B8'
            : colorMap.get(name) || CHART_COLORS[i % CHART_COLORS.length]
      }))
      .sort((a, b) => b.value - a.value)
  }, [customers, picOptions])

  // KPI Tài chính theo năm tổng quan (selectedYear)
  const financeKpiStats = useMemo(() => {
    const yearPrefix = `${selectedYear}-`
    let dvktRevenueYear = 0
    let dvktPaidYear = 0
    let dvktRemainingDebt = 0

    if (dvktData) {
      const yearEnterprises = dvktData.enterprises.filter((e) => e.debt_year === selectedYear)
      const yearPeriods = dvktData.periods.filter((p) => p.debt_year === selectedYear)
      const entIds = new Set(yearEnterprises.map((e) => e.id))
      const periodTotals = new Map<string, { receivable: number; paid: number; debt: number }>()
      for (const p of yearPeriods) {
        periodTotals.set(p.period_key, { receivable: 0, paid: 0, debt: 0 })
      }
      for (const d of dvktData.debts) {
        if (!entIds.has(d.enterprise_id)) continue
        const bucket = periodTotals.get(d.period_key)
        if (!bucket) continue
        const receivable = Number(d.receivable_amount) || 0
        const paid = Number(d.paid_amount) || 0
        bucket.receivable += receivable
        bucket.paid += paid
        bucket.debt += receivable - paid
      }
      for (const p of yearPeriods) {
        const b = periodTotals.get(p.period_key) || { receivable: 0, paid: 0, debt: 0 }
        if (p.period_key.endsWith('_con')) {
          dvktRemainingDebt += b.debt
        } else {
          dvktRevenueYear += b.receivable
          dvktPaidYear += b.paid
          dvktRemainingDebt += b.debt
        }
      }
    }

    let otherRevenueYear = 0
    let otherRevenueCurrentMonth = 0
    let otherYearReceivableDebt = 0
    let otherYearPaidDebt = 0
    let otherRemainingDebt = 0

    for (const c of cases) {
      if (isCancelledCase(c)) continue
      const tg = Number(c.intermediary_price) || 0
      const receivedDate = c.received_date || ''

      if (receivedDate.startsWith(currentMonthPrefix)) {
        otherRevenueCurrentMonth += tg
      }
      if (receivedDate.startsWith(yearPrefix)) {
        otherRevenueYear += tg
        const sender = (c.info_sender || '').trim()
        if (sender) {
          const isPaid = (c.payment_status || '').toLowerCase().includes('đã thanh toán')
          otherYearReceivableDebt += tg
          if (isPaid) {
            otherYearPaidDebt += tg
          } else {
            otherRemainingDebt += tg
          }
        }
      }
    }

    return {
      totalBongSenRevenue: dvktRevenueYear + otherRevenueYear,
      dvktRevenueYear,
      dvktPaidYear,
      dvktRemainingDebt,
      otherRevenueYear,
      otherRevenueCurrentMonth,
      otherYearReceivableDebt,
      otherYearPaidDebt,
      otherRemainingDebt
    }
  }, [cases, dvktData, selectedYear, currentMonthPrefix])

  // Biểu đồ Doanh thu DVKT theo Quý (filter riêng dvktQuarterYear)
  const dvktQuarterRevenue = useMemo(() => {
    if (!dvktData) return []
    const yearEnterprises = dvktData.enterprises.filter((e) => e.debt_year === dvktQuarterYear)
    const yearPeriods = dvktData.periods.filter((p) => p.debt_year === dvktQuarterYear && !p.period_key.endsWith('_con'))
    const entIds = new Set(yearEnterprises.map((e) => e.id))
    const periodTotals = new Map<string, number>()
    for (const p of yearPeriods) periodTotals.set(p.period_key, 0)

    for (const d of dvktData.debts) {
      if (!entIds.has(d.enterprise_id) || !periodTotals.has(d.period_key)) continue
      periodTotals.set(d.period_key, (periodTotals.get(d.period_key) || 0) + (Number(d.receivable_amount) || 0))
    }

    return yearPeriods.map((p) => ({
      quarter: p.label,
      revenue: periodTotals.get(p.period_key) || 0
    }))
  }, [dvktData, dvktQuarterYear])

  // Biểu đồ Doanh thu DV khác theo Quý (filter riêng otherQuarterYear)
  const otherQuarterRevenue = useMemo(() => {
    const shortYr = String(otherQuarterYear).slice(-2)
    const buckets = [
      { quarter: `Q1/${shortYr}`, revenue: 0 },
      { quarter: `Q2/${shortYr}`, revenue: 0 },
      { quarter: `Q3/${shortYr}`, revenue: 0 },
      { quarter: `Q4/${shortYr}`, revenue: 0 }
    ]
    const prefix = `${otherQuarterYear}-`
    for (const c of cases) {
      if (isCancelledCase(c)) continue
      const receivedDate = c.received_date || ''
      if (!receivedDate.startsWith(prefix)) continue
      const m = Number(receivedDate.slice(5, 7))
      if (m >= 1 && m <= 12) {
        buckets[Math.floor((m - 1) / 3)].revenue += Number(c.intermediary_price) || 0
      }
    }
    return buckets
  }, [cases, otherQuarterYear])

  // Top 10 công ty nợ DV kế toán nhiều (theo topDebtYear)
  const topDvktDebtEnterprises = useMemo(() => {
    if (!dvktData) return []
    const yearEnterprises = dvktData.enterprises.filter((e) => e.debt_year === topDebtYear)
    const activePeriodKeys = new Set(
      dvktData.periods.filter((p) => p.debt_year === topDebtYear).map((p) => p.period_key)
    )
    const statsByEnt = new Map<string, { receivable: number; paid: number; debt: number }>()
    for (const e of yearEnterprises) {
      statsByEnt.set(e.id, { receivable: 0, paid: 0, debt: 0 })
    }
    for (const d of dvktData.debts) {
      if (!activePeriodKeys.has(d.period_key)) continue
      const bucket = statsByEnt.get(d.enterprise_id)
      if (!bucket) continue
      const rec = Number(d.receivable_amount) || 0
      const paid = Number(d.paid_amount) || 0
      const debt = rec - paid
      if (d.period_key.endsWith('_con')) {
        bucket.receivable += debt
        bucket.debt += debt
      } else {
        bucket.receivable += rec
        bucket.paid += paid
        bucket.debt += debt
      }
    }
    return yearEnterprises
      .map((e) => {
        const s = statsByEnt.get(e.id) || { receivable: 0, paid: 0, debt: 0 }
        return {
          id: e.id,
          companyName: e.company_name,
          receivable: s.receivable,
          paid: s.paid,
          debt: s.debt
        }
      })
      .filter((row) => row.debt > 0)
      .sort((a, b) => b.debt - a.debt)
      .slice(0, 10)
  }, [dvktData, topDebtYear])

  const filingOptionMap = useMemo(() => {
    const m = new Map<string, CasePillOption>()
    for (const o of filingOptions) m.set(o.label, o)
    return m
  }, [filingOptions])

  const paymentOptionMap = useMemo(() => {
    const m = new Map<string, CasePillOption>()
    for (const o of paymentOptions) m.set(o.label, o)
    return m
  }, [paymentOptions])

  const inProgressCases = useMemo(() => cases.filter((c) => !isTerminalCase(c)), [cases])

  // Top 10 công ty đã nhận hồ sơ lâu nhưng vẫn đang xử lý ở Hồ sơ dịch vụ
  const topOldestInProgressCases = useMemo(() => {
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const todayMs = todayStart.getTime()
    return [...inProgressCases]
      .sort((a, b) => {
        const da = a.received_date || '9999-12-31'
        const db = b.received_date || '9999-12-31'
        return da.localeCompare(db)
      })
      .slice(0, 10)
      .map((c) => {
        const recMs = c.received_date ? new Date(`${c.received_date}T00:00:00`).getTime() : NaN
        const ageDays = Number.isFinite(recMs) ? Math.max(0, Math.floor((todayMs - recMs) / 86_400_000)) : null
        const statusLabel = (c.filing_status || '').trim() || 'Chưa cập nhật'
        const statusOpt = filingOptionMap.get(statusLabel)
        return {
          id: c.id,
          companyName: (c.company_name_display || '').trim() || c.customer?.company_name || '—',
          serviceName: (c.service_type_label || '').trim() || c.service?.name || c.procedure_name || '—',
          receivedDate: c.received_date,
          ageDays,
          statusLabel,
          statusColor: getFilingSliceColor(statusLabel, 0, filingOptionMap),
          statusBg: statusOpt?.bg_color,
          statusText: statusOpt?.text_color,
          staffShort: getShortStaffName(c.assigned_staff?.full_name) || '—'
        }
      })
  }, [inProgressCases, filingOptionMap])

  // Hồ sơ đang xử lý theo Người làm (loại trừ Hoàn tất & Hủy -> Donut Chart ở phía dưới)
  const inProgressByStaff = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of inProgressCases) {
      const shortName = getShortStaffName(c.assigned_staff?.full_name) || 'Chưa phân công'
      map.set(shortName, (map.get(shortName) || 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, value], i) => ({
        name,
        value,
        color: name === 'Chưa phân công' ? '#94A3B8' : CHART_COLORS[i % CHART_COLORS.length]
      }))
      .sort((a, b) => b.value - a.value)
  }, [inProgressCases])

  // Phân bổ theo Loại dịch vụ (theo năm đã chọn)
  const casesByService = useMemo(() => {
    const map = new Map<string, number>()
    const prefix = serviceYear === 'all' ? '' : `${serviceYear}-`
    for (const c of cases) {
      if (prefix && !(c.received_date || '').startsWith(prefix)) continue
      const name = (c.service_type_label || '').trim() || c.service?.name || c.procedure_name || 'Khác'
      map.set(name, (map.get(name) || 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [cases, serviceYear])

  // Tổng hợp Trạng thái Thanh toán (TTTT)
  const casesByPaymentStatus = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of cases) {
      const label = (c.payment_status || '').trim() || 'Chưa cập nhật'
      map.set(label, (map.get(label) || 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, value], i) => ({ name, value, color: getPaymentSliceColor(name, i, paymentOptionMap) }))
      .sort((a, b) => b.value - a.value)
  }, [cases, paymentOptionMap])

  // Tổng hợp Trạng thái xử lý (tất cả hồ sơ)
  const casesByFilingStatus = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of cases) {
      const label = (c.filing_status || '').trim() || 'Chưa cập nhật'
      map.set(label, (map.get(label) || 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, value], i) => ({ name, value, color: getFilingSliceColor(name, i, filingOptionMap) }))
      .sort((a, b) => b.value - a.value)
  }, [cases, filingOptionMap])

  const serviceInnerHeight = Math.max(204, casesByService.length * 22)

  return (
    <div className="space-y-3">
      {/* Header trang */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Dashboard Tổng quan</h1>
          <p className="text-xs text-slate-500">
            Xin chào, <strong>{profile?.full_name}</strong> — Tổng quan tài chính, công nợ &amp; tiến độ hồ sơ
          </p>
        </div>
        {canViewFinance && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Năm tổng quan:</span>
            <YearFilterSelect
              value={String(selectedYear)}
              onChange={(v) => setSelectedYear(Number(v))}
              years={yearOptions}
            />
          </div>
        )}
      </div>

      {/* HÀNG 1: Bento 3 vùng ngang (Tổng quan + Khách hàng | 2x2 KPI Tài chính | Doanh thu DVKT theo Quý) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Cột Trái: Tổng doanh thu Bông Sen + 3 mini card Khách hàng */}
        <Card className="lg:col-span-4 border-slate-200/80 shadow-none flex flex-col justify-between">
          <CardContent className="p-3.5 flex flex-col justify-between h-full gap-3">
            {canViewFinance ? (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Doanh thu Bông Sen ({selectedYear})
                  </span>
                  <span className="h-7 w-7 rounded-lg bg-blue-50 text-primary flex items-center justify-center">
                    <TrendingUp className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-bold text-primary mt-1 tabular-nums">
                  {formatCurrency(financeKpiStats.totalBongSenRevenue)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  DVKT: <strong className="text-slate-700">{formatCurrency(financeKpiStats.dvktRevenueYear)}</strong>
                  {' • '}DV Khác:{' '}
                  <strong className="text-slate-700">{formatCurrency(financeKpiStats.otherRevenueYear)}</strong>
                </div>
              </div>
            ) : (
              <div>
                <div className="text-xs font-medium text-slate-500">Hồ sơ dịch vụ</div>
                <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{cases.length}</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Đang xử lý: <strong className="text-primary">{inProgressCases.length}</strong> hồ sơ
                </div>
              </div>
            )}

            <div className="pt-2.5 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium text-slate-500">Khách hàng (CRM)</span>
                <button
                  type="button"
                  onClick={() => navigate('/customers')}
                  className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                >
                  Chi tiết <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div
                  onClick={() => navigate('/customers')}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 cursor-pointer hover:border-blue-300 transition-colors"
                >
                  <div className="text-[10px] text-slate-500">Tổng KH</div>
                  <div className="text-base font-bold text-slate-900 tabular-nums">{customerStats.total}</div>
                </div>
                <div
                  onClick={() => navigate('/customers')}
                  className="rounded-lg border border-emerald-200/70 bg-emerald-50/60 px-2.5 py-2 cursor-pointer hover:border-emerald-300 transition-colors"
                >
                  <div className="text-[10px] text-emerald-700">Hoạt động</div>
                  <div className="text-base font-bold text-emerald-700 tabular-nums">{customerStats.active}</div>
                </div>
                <div
                  onClick={() => navigate('/customers')}
                  className="rounded-lg border border-red-200/70 bg-rose-50/60 px-2.5 py-2 cursor-pointer hover:border-red-300 transition-colors"
                >
                  <div className="text-[10px] text-rose-600">Ngưng HĐ</div>
                  <div className="text-base font-bold text-rose-600 tabular-nums">{customerStats.inactive}</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Cột Giữa & Cột Phải (Nhân viên chỉ xem Phân bổ Loại dịch vụ ở đây) */}
        {canViewFinance ? (
          <div className="lg:col-span-4 grid grid-cols-2 gap-3">
            <Card
              onClick={() => navigate('/finance')}
              className="border-blue-200/90 bg-blue-50/40 shadow-none cursor-pointer hover:border-blue-300 transition-colors"
            >
              <CardContent className="p-3 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-blue-900">Doanh thu DVKT</span>
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                </div>
                <div className="mt-1">
                  <div className="text-lg font-bold text-emerald-700 tabular-nums leading-tight">
                    {formatCurrency(financeKpiStats.dvktRevenueYear)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">Phải thu năm {selectedYear}</div>
                </div>
              </CardContent>
            </Card>

            <Card
              onClick={() => navigate('/cases')}
              className="border-slate-200/80 shadow-none cursor-pointer hover:border-blue-300 transition-colors"
            >
              <CardContent className="p-3 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-slate-500">Doanh thu DV khác</span>
                  <TrendingUp className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                </div>
                <div className="mt-1">
                  <div className="text-lg font-bold text-indigo-700 tabular-nums leading-tight">
                    {formatCurrency(financeKpiStats.otherRevenueYear)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 truncate">
                    T{currentMonthLabel.slice(0, 2)}: {formatCurrency(financeKpiStats.otherRevenueCurrentMonth)}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card
              onClick={() => navigate('/finance')}
              className="border-slate-200/80 shadow-none cursor-pointer hover:border-blue-300 transition-colors"
            >
              <CardContent className="p-3 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-slate-500">Công nợ DVKT</span>
                  <Wallet className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                </div>
                <div className="mt-1">
                  <div className="text-lg font-bold text-amber-600 tabular-nums leading-tight">
                    {formatCurrency(financeKpiStats.dvktRemainingDebt)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 truncate">
                    Đã trả: <strong className="text-emerald-700">{formatCurrency(financeKpiStats.dvktPaidYear)}</strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card
              onClick={() => navigate('/other-debt')}
              className="border-slate-200/80 shadow-none cursor-pointer hover:border-blue-300 transition-colors"
            >
              <CardContent className="p-3 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-slate-500">Công nợ DV khác</span>
                  <HandCoins className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                </div>
                <div className="mt-1">
                  <div className="text-lg font-bold text-blue-700 tabular-nums leading-tight">
                    {formatCurrency(financeKpiStats.otherRemainingDebt)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 truncate">
                    Đã thu: <strong className="text-emerald-700">{formatCurrency(financeKpiStats.otherYearPaidDebt)}</strong>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* Cột Phải: Doanh thu DVKT theo Quý (hiển thị dạng ô đồng bộ KPI) hoặc Phân bổ Loại DV cho nhân viên */}
        {canViewFinance ? (
          <Card className="lg:col-span-4 border-slate-200/80 shadow-none flex flex-col">
            <CardHeader className="py-2.5 px-3.5 pb-1.5 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-[13px] font-medium text-slate-700">Doanh thu DVKT theo Quý</CardTitle>
              <YearFilterSelect
                value={String(dvktQuarterYear)}
                onChange={(v) => setDvktQuarterYear(Number(v))}
                years={yearOptions}
              />
            </CardHeader>
            <CardContent className="px-3.5 pb-3.5 pt-1 flex-1 flex flex-col">
              {dvktQuarterRevenue.length === 0 ? (
                <div className="flex-1 min-h-[140px] flex items-center justify-center text-xs text-slate-400">
                  Chưa có dữ liệu kỳ DVKT năm {dvktQuarterYear}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 flex-1">
                  {dvktQuarterRevenue.map((q) => (
                    <div
                      key={q.quarter}
                      onClick={() => navigate('/finance')}
                      className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-2.5 flex flex-col justify-between cursor-pointer hover:border-emerald-300 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-medium text-slate-500">{q.quarter}</span>
                        <TrendingUp className="h-3 w-3 text-emerald-600 shrink-0" />
                      </div>
                      <div className="mt-1">
                        <div className="text-base font-bold text-emerald-700 tabular-nums leading-tight">
                          {formatCurrency(q.revenue)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Phải thu</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="lg:col-span-8 border-slate-200/80 shadow-none flex flex-col">
            <CardHeader className="py-2.5 px-3.5 pb-1 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-[13px] font-medium text-slate-700">
                Phân bổ Loại dịch vụ ({casesByService.length})
              </CardTitle>
              <YearFilterSelect value={serviceYear} onChange={setServiceYear} years={yearOptions} includeAll />
            </CardHeader>
            <CardContent className="px-3.5 pb-3 pt-1">
              <div className="h-44 overflow-y-auto pr-1">
                <div style={{ height: serviceInnerHeight }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={casesByService} layout="vertical" margin={{ top: 4, right: 26, left: 0, bottom: 2 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" strokeOpacity={0.6} />
                      <XAxis type="number" allowDecimals={false} hide />
                      <YAxis type="category" dataKey="name" interval={0} width={156} axisLine={false} tickLine={false} tick={{ fontSize: 10.5 }} />
                      <Tooltip cursor={{ fill: 'rgba(148, 163, 184, 0.10)' }} formatter={(val: number) => [`${val} hồ sơ`, 'Số lượng']} />
                      <Bar dataKey="value" name="Số lượng" fill="#0EA5E9" barSize={11} radius={[0, 5, 5, 0]}>
                        <LabelList dataKey="value" position="right" className="fill-slate-600 dark:fill-slate-300 text-[10px] font-medium" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* HÀNG 2 (tài chính): Doanh thu DV khác theo Quý | Phân bổ Loại dịch vụ */}
      {canViewFinance && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <Card className="lg:col-span-5 border-slate-200/80 shadow-none flex flex-col">
            <CardHeader className="py-2.5 px-3.5 pb-1 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-[13px] font-medium text-slate-700">Doanh thu DV khác theo Quý</CardTitle>
              <YearFilterSelect
                value={String(otherQuarterYear)}
                onChange={(v) => setOtherQuarterYear(Number(v))}
                years={yearOptions}
              />
            </CardHeader>
            <CardContent className="px-3.5 pb-3 pt-1 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={otherQuarterRevenue} margin={{ top: 18, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" strokeOpacity={0.6} />
                  <XAxis dataKey="quarter" interval={0} axisLine={false} tickLine={false} tick={{ fontSize: 10.5 }} />
                  <YAxis width={44} axisLine={false} tickLine={false} tickFormatter={formatCompactMillions} tick={{ fontSize: 10 }} />
                  <Tooltip cursor={{ fill: 'rgba(148, 163, 184, 0.10)' }} formatter={(val: number) => formatCurrency(val)} />
                  <Bar dataKey="revenue" name="Doanh thu (Giá TG)" fill="#2563EB" barSize={26} radius={[6, 6, 0, 0]}>
                    <LabelList
                      dataKey="revenue"
                      position="top"
                      formatter={(val: number) => (val ? formatCompactMillions(val) : '')}
                      className="fill-slate-600 dark:fill-slate-300 text-[10px] font-medium"
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 border-slate-200/80 shadow-none flex flex-col">
            <CardHeader className="py-2 px-3.5 pb-1 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-[13px] font-medium text-slate-700">
                Phân bổ Loại dịch vụ ({casesByService.length})
              </CardTitle>
              <YearFilterSelect value={serviceYear} onChange={setServiceYear} years={yearOptions} includeAll />
            </CardHeader>
            <CardContent className="px-3.5 pb-3 pt-1">
              {casesByService.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                  Chưa có hồ sơ trong kỳ chọn
                </div>
              ) : (
                <div className="h-48 overflow-y-auto pr-1">
                  <div style={{ height: serviceInnerHeight }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={casesByService} layout="vertical" margin={{ top: 4, right: 28, left: 0, bottom: 2 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" strokeOpacity={0.6} />
                        <XAxis type="number" allowDecimals={false} hide />
                        <YAxis
                          type="category"
                          dataKey="name"
                          interval={0}
                          width={165}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 10.5 }}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(148, 163, 184, 0.10)' }}
                          formatter={(val: number) => [`${val} hồ sơ`, 'Số lượng']}
                        />
                        <Bar dataKey="value" name="Số lượng" fill="#0EA5E9" barSize={11} radius={[0, 5, 5, 0]}>
                          <LabelList
                            dataKey="value"
                            position="right"
                            className="fill-slate-600 dark:fill-slate-300 text-[10px] font-medium"
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* HÀNG 3: 2 Top 10 đứng ngang hàng nhau */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {canViewFinance && (
          <Card className="lg:col-span-5 border-slate-200/80 shadow-none overflow-hidden flex flex-col">
            <CardHeader className="py-2 px-3.5 border-b border-slate-100 flex flex-row items-center justify-between gap-2 space-y-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <CardTitle className="text-[13px] font-medium text-slate-700 truncate">
                  Top 10 công ty nợ DVKT nhiều
                </CardTitle>
                <button
                  type="button"
                  onClick={() => navigate('/finance')}
                  className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
                  title="Mở bảng Công nợ DVKT"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <YearFilterSelect
                value={String(topDebtYear)}
                onChange={(v) => setTopDebtYear(Number(v))}
                years={yearOptions}
              />
            </CardHeader>
            <CardContent className="p-0 h-56 overflow-auto">
              {topDvktDebtEnterprises.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Không có công nợ DVKT tồn đọng năm {topDebtYear}
                </div>
              ) : (
                <table className="w-full text-[11px] border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-left font-medium text-slate-500 w-8">
                        #
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-left font-medium text-slate-500">
                        Doanh nghiệp
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-right font-medium text-slate-500 whitespace-nowrap">
                        Dư nợ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                    {topDvktDebtEnterprises.map((row, idx) => (
                      <tr
                        key={row.id}
                        onClick={() => navigate('/finance')}
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td className="px-3 py-1.5 text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="px-3 py-1.5 font-medium text-slate-800" title={row.companyName}>
                          {row.companyName}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-amber-600 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.debt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        )}

        <Card className={`${canViewFinance ? 'lg:col-span-7' : 'lg:col-span-12'} border-slate-200/80 shadow-none overflow-hidden flex flex-col`}>
          <CardHeader className="py-2 px-3.5 border-b border-slate-100 flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-2 min-w-0">
              <CardTitle className="text-[13px] font-medium text-slate-700 truncate">
                Top 10 công ty nhận hồ sơ lâu đang xử lý
              </CardTitle>
              <button
                type="button"
                onClick={() => navigate('/cases')}
                className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
              >
                Xem hồ sơ <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
            <span className="text-[11px] font-normal text-slate-400 shrink-0 tabular-nums">
              {inProgressCases.length} đang xử lý
            </span>
          </CardHeader>
          <CardContent className="p-0 h-56 overflow-auto">
            {topOldestInProgressCases.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Không có hồ sơ đang xử lý
              </div>
            ) : (
              <table className="w-full text-[11px] border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-left font-medium text-slate-500 w-8">
                      #
                    </th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-left font-medium text-slate-500">
                      Tên công ty
                    </th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-left font-medium text-slate-500">
                      Loại dịch vụ
                    </th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-right font-medium text-slate-500 whitespace-nowrap">
                      Ngày
                    </th>
                  </tr>
                </thead>
                <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                  {topOldestInProgressCases.map((row, idx) => (
                    <tr
                      key={row.id}
                      onClick={() => navigate('/cases')}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-1.5 text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="px-3 py-1.5 font-medium text-slate-800" title={row.companyName}>
                        {row.companyName}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600" title={row.serviceName}>
                        {row.serviceName}
                      </td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap text-slate-600 tabular-nums">
                        {formatDate(row.receivedDate)}
                        {row.ageDays !== null && (
                          <span className="ml-1 text-[10px] font-medium text-amber-600">
                            ({row.ageDays}d)
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* HÀNG 4 (phía dưới): 4 biểu đồ tròn nằm ngang hàng đúng thứ tự */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* 1. Phân bổ khách hàng theo Nhân sự */}
        <Card className="border-slate-200/80 shadow-none flex flex-col">
          <CardHeader className="py-2.5 px-3.5 pb-1 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-[13px] font-medium text-slate-700">
              Phân bổ khách hàng theo Nhân sự
            </CardTitle>
            <span className="text-[11px] font-normal text-slate-400 tabular-nums shrink-0">
              {customers.length} KH
            </span>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 pt-1 flex-1">
            <DonutChartCardBody data={customersByPic} centerLabel="Tổng KH" unitLabel="khách hàng" />
          </CardContent>
        </Card>

        {/* 2. Tổng quan Trạng thái hồ sơ */}
        <Card className="border-slate-200/80 shadow-none flex flex-col">
          <CardHeader className="py-2.5 px-3.5 pb-1 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-[13px] font-medium text-slate-700">
              Tổng quan Trạng thái hồ sơ
            </CardTitle>
            <span className="text-[11px] font-normal text-slate-400 tabular-nums shrink-0">
              {cases.length} HS
            </span>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 pt-1 flex-1">
            <DonutChartCardBody data={casesByFilingStatus} centerLabel="Tổng HS" />
          </CardContent>
        </Card>

        {/* 3. Nhân sự đang xử lý Hồ sơ (không tính Hoàn tất, Hủy) */}
        <Card className="border-slate-200/80 shadow-none flex flex-col">
          <CardHeader className="py-2.5 px-3.5 pb-1 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-[13px] font-medium text-slate-700">
              Nhân sự đang xử lý Hồ sơ
            </CardTitle>
            <span className="text-[11px] font-normal text-slate-400 tabular-nums shrink-0">
              {inProgressCases.length} HS
            </span>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 pt-1 flex-1">
            <DonutChartCardBody
              data={inProgressByStaff}
              centerLabel="Đang xử lý"
              emptyText="Không có hồ sơ đang xử lý"
            />
          </CardContent>
        </Card>

        {/* 4. Trạng thái thanh toán */}
        <Card className="border-slate-200/80 shadow-none flex flex-col">
          <CardHeader className="py-2.5 px-3.5 pb-1 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-[13px] font-medium text-slate-700">
              Trạng thái thanh toán
            </CardTitle>
            <span className="text-[11px] font-normal text-slate-400 tabular-nums shrink-0">
              {cases.length} HS
            </span>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 pt-1 flex-1">
            <DonutChartCardBody data={casesByPaymentStatus} centerLabel="Tổng HS" />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
