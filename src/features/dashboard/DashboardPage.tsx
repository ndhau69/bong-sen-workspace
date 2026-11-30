import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Users,
  UserCheck,
  UserX,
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
  Pie,
  Legend
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { Permissions } from '@/lib/permissions'
import { formatCurrency } from '@/lib/formatters'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type {
  Customer,
  CustomerPicOption,
  DvktDebtEnterprise,
  DvktDebtPeriod,
  DvktEnterpriseDebt,
  ServiceCase
} from '@/types/database'

const CHART_COLORS = ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#8B5CF6', '#EF4444', '#64748B', '#EC4899']

function getPaymentSliceColor(label: string, idx: number): string {
  const s = label.toLowerCase()
  if (s.includes('đã thanh toán')) return '#10B981'
  if (s.includes('chưa thanh toán')) return '#EF4444'
  return CHART_COLORS[idx % CHART_COLORS.length]
}

function getFilingSliceColor(label: string, idx: number): string {
  const s = label.toLowerCase()
  if (s.includes('hoàn tất')) return '#10B981'
  if (s.includes('đã nộp')) return '#2563EB'
  if (s.includes('mới nhận') || s.includes('mới nộp')) return '#F59E0B'
  if (s.includes('gửi kh') || s.includes('ký')) return '#8B5CF6'
  return CHART_COLORS[idx % CHART_COLORS.length]
}

function formatCompactMillions(value: number): string {
  if (!value) return '0'
  if (Math.abs(value) >= 1_000_000) {
    const tr = Number((value / 1_000_000).toFixed(2))
    return `${tr}tr`
  }
  return new Intl.NumberFormat('vi-VN').format(value)
}

export function DashboardPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const canViewFinance = Permissions.canViewFinance(profile?.role)

  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonthPrefix = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const currentMonthLabel = `${String(now.getMonth() + 1).padStart(2, '0')}/${currentYear}`

  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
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

  const { data: cases = [] } = useQuery({
    queryKey: ['dashboard-cases'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_cases')
        .select(
          'id, service_type_label, procedure_name, received_date, intermediary_price, info_sender, filing_status, payment_status, kanban_status, service:services(name)'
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
        supabase.from('dvkt_debt_enterprises').select('id, debt_year'),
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
        enterprises: (entRes.data || []) as Pick<DvktDebtEnterprise, 'id' | 'debt_year'>[],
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

  const financeStats = useMemo(() => {
    const yearPrefix = `${selectedYear}-`

    // 1. Dịch vụ Kế toán (theo selectedYear): Doanh thu = tổng Phải thu các quý; Công nợ = tổng Dư nợ
    let dvktRevenueYear = 0
    let dvktPaidYear = 0
    let dvktRemainingDebt = 0
    const quarterRevenue: Array<{ quarter: string; revenue: number; paid: number }> = []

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
          quarterRevenue.push({
            quarter: p.label,
            revenue: b.receivable,
            paid: b.paid
          })
        }
      }
    }

    // 2. Dịch vụ khác (theo selectedYear, lấy từ Giá TG): Doanh thu cả năm & tháng hiện tại; Công nợ nguyên năm selectedYear
    let otherRevenueYear = 0
    let otherRevenueCurrentMonth = 0
    let otherYearReceivableDebt = 0
    let otherYearPaidDebt = 0
    let otherRemainingDebt = 0
    const otherMonthBuckets = Array.from({ length: 12 }, (_, idx) => ({
      month: `T${String(idx + 1).padStart(2, '0')}`,
      revenue: 0
    }))

    for (const c of cases) {
      if (c.kanban_status === 'cancelled') continue
      const tg = Number(c.intermediary_price) || 0
      const receivedDate = c.received_date || ''

      if (receivedDate.startsWith(currentMonthPrefix)) {
        otherRevenueCurrentMonth += tg
      }

      if (receivedDate.startsWith(yearPrefix)) {
        otherRevenueYear += tg
        const mIdx = Number(receivedDate.slice(5, 7)) - 1
        if (mIdx >= 0 && mIdx < 12) {
          otherMonthBuckets[mIdx].revenue += tg
        }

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

    const totalBongSenRevenue = dvktRevenueYear + otherRevenueYear

    return {
      totalBongSenRevenue,
      dvktRevenueYear,
      dvktPaidYear,
      dvktRemainingDebt,
      quarterRevenue,
      otherRevenueYear,
      otherRevenueCurrentMonth,
      otherYearReceivableDebt,
      otherYearPaidDebt,
      otherRemainingDebt,
      otherRevenueByMonth: otherMonthBuckets
    }
  }, [cases, dvktData, selectedYear, currentMonthPrefix])

  // Lấy TẤT CẢ loại dịch vụ theo năm đã chọn (mặc định năm hiện tại)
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

  // Biểu đồ tròn Trạng thái Thanh toán (TTTT)
  const casesByPaymentStatus = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of cases) {
      const label = (c.payment_status || '').trim() || 'Chưa cập nhật'
      map.set(label, (map.get(label) || 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, value], i) => ({ name, value, color: getPaymentSliceColor(name, i) }))
      .sort((a, b) => b.value - a.value)
  }, [cases])

  // Biểu đồ tròn Trạng thái xử lý (filing_status)
  const casesByFilingStatus = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of cases) {
      const label = (c.filing_status || '').trim() || 'Chưa cập nhật'
      map.set(label, (map.get(label) || 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, value], i) => ({ name, value, color: getFilingSliceColor(name, i) }))
      .sort((a, b) => b.value - a.value)
  }, [cases])

  const customerKpis = [
    { label: 'Tổng khách hàng', value: customerStats.total, icon: Users, color: 'text-blue-600 bg-blue-50', to: '/customers' },
    { label: 'KH đang hoạt động', value: customerStats.active, icon: UserCheck, color: 'text-emerald-600 bg-emerald-50', to: '/customers' },
    { label: 'KH ngưng hoạt động', value: customerStats.inactive, icon: UserX, color: 'text-rose-600 bg-rose-50', to: '/customers' }
  ]

  const serviceChartHeight = Math.max(300, casesByService.length * 30)

  const yearFilterSelect = (
    <Select value={String(selectedYear)} onValueChange={(v) => setSelectedYear(Number(v))}>
      <SelectTrigger className="h-7 w-auto min-w-[96px] whitespace-nowrap gap-1.5 px-2.5 text-[11px] font-medium bg-white">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {yearOptions.map((y) => (
          <SelectItem key={y} value={String(y)} className="text-[11px]">
            Năm {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard Tổng quan</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Xin chào, <strong>{profile?.full_name}</strong> — Tổng quan khách hàng, doanh thu &amp; công nợ năm {selectedYear}
          </p>
        </div>
        {canViewFinance && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Năm dữ liệu:</span>
            {yearFilterSelect}
          </div>
        )}
      </div>

      {/* KPI Khách hàng */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {customerKpis.map((item) => {
          const Icon = item.icon
          return (
            <Card
              key={item.label}
              onClick={() => navigate(item.to)}
              className="cursor-pointer hover:border-blue-300 transition-colors"
            >
              <CardContent className="pt-4 pb-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">{item.label}</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{item.value}</div>
                </div>
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Doanh thu (Tổng Bông Sen + DVKT + DV Khác) & Công nợ (DVKT + DV Khác nguyên năm) */}
      {canViewFinance && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Card className="border-blue-200 bg-blue-50/40">
              <CardContent className="pt-4 pb-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-blue-900">
                    Doanh thu Bông Sen (Năm {selectedYear})
                  </div>
                  <div className="text-2xl font-bold text-primary mt-1">
                    {formatCurrency(financeStats.totalBongSenRevenue)}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    DVKT: <strong>{formatCurrency(financeStats.dvktRevenueYear)}</strong> + DV Khác:{' '}
                    <strong>{formatCurrency(financeStats.otherRevenueYear)}</strong>
                  </div>
                </div>
                <div className="h-10 w-10 rounded-xl bg-blue-100 text-primary flex items-center justify-center shrink-0">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card onClick={() => navigate('/finance')} className="cursor-pointer hover:border-blue-300 transition-colors">
              <CardContent className="pt-4 pb-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Doanh thu DVKT (Năm {selectedYear})
                  </div>
                  <div className="text-2xl font-bold text-emerald-700 mt-1">
                    {formatCurrency(financeStats.dvktRevenueYear)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Bằng tổng số Phải thu năm {selectedYear}
                  </div>
                </div>
                <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card onClick={() => navigate('/cases')} className="cursor-pointer hover:border-blue-300 transition-colors">
              <CardContent className="pt-4 pb-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Doanh thu Dịch vụ khác (Năm {selectedYear})
                  </div>
                  <div className="text-2xl font-bold text-indigo-700 mt-1">
                    {formatCurrency(financeStats.otherRevenueYear)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Tháng {currentMonthLabel} (Giá TG):{' '}
                    <strong className="text-slate-800">{formatCurrency(financeStats.otherRevenueCurrentMonth)}</strong>
                  </div>
                </div>
                <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Card onClick={() => navigate('/finance')} className="cursor-pointer hover:border-blue-300 transition-colors">
              <CardContent className="pt-4 pb-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Công nợ DVKT (Năm {selectedYear})
                  </div>
                  <div className="text-2xl font-bold text-amber-600 mt-1">
                    {formatCurrency(financeStats.dvktRemainingDebt)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Đã trả: <strong className="text-emerald-700">{formatCurrency(financeStats.dvktPaidYear)}</strong>
                  </div>
                </div>
                <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Wallet className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card onClick={() => navigate('/other-debt')} className="cursor-pointer hover:border-blue-300 transition-colors">
              <CardContent className="pt-4 pb-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Công nợ Dịch vụ khác (Năm {selectedYear})
                  </div>
                  <div className="text-2xl font-bold text-blue-700 mt-1">
                    {formatCurrency(financeStats.otherRemainingDebt)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Phải thu TG: <strong>{formatCurrency(financeStats.otherYearReceivableDebt)}</strong> • Đã thu:{' '}
                    <strong className="text-emerald-700">{formatCurrency(financeStats.otherYearPaidDebt)}</strong>
                  </div>
                </div>
                <div className="h-10 w-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <HandCoins className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Biểu đồ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {canViewFinance && (
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm">
                Doanh thu DVKT theo quý — Năm {selectedYear} (Phải thu)
              </CardTitle>
              {yearFilterSelect}
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeStats.quarterRevenue} margin={{ top: 18, right: 16, left: 4, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="quarter" interval={0} tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={formatCompactMillions} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatCurrency(val)} />
                  <Bar dataKey="revenue" name="Phải thu" fill="#10B981" radius={[4, 4, 0, 0]}>
                    <LabelList
                      dataKey="revenue"
                      position="top"
                      formatter={(val: number) => (val ? formatCompactMillions(val) : '')}
                      style={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {canViewFinance && (
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm">
                Doanh thu DV khác theo tháng — Năm {selectedYear} (Giá TG)
              </CardTitle>
              {yearFilterSelect}
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeStats.otherRevenueByMonth} margin={{ top: 20, right: 16, left: 4, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" interval={0} tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={formatCompactMillions} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatCurrency(val)} />
                  <Bar dataKey="revenue" name="Doanh thu (Giá TG)" fill="#2563EB" radius={[4, 4, 0, 0]}>
                    <LabelList
                      dataKey="revenue"
                      position="top"
                      formatter={(val: number) => (val ? formatCompactMillions(val) : '')}
                      style={{ fontSize: 9.5, fill: '#334155', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Khách hàng theo PIC ({customers.length} KH)</CardTitle>
          </CardHeader>
          <CardContent style={{ height: serviceChartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={customersByPic} margin={{ top: 18, right: 16, left: 0, bottom: 32 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={56}
                  tick={{ fontSize: 10 }}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => [`${val} khách hàng`, 'Số lượng']} />
                <Bar dataKey="value" name="Số khách hàng" radius={[4, 4, 0, 0]}>
                  {customersByPic.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                  <LabelList dataKey="value" position="top" style={{ fontSize: 10, fill: '#334155', fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-sm">
              Phân bổ theo Loại dịch vụ ({casesByService.length} loại)
            </CardTitle>
            <Select value={serviceYear} onValueChange={setServiceYear}>
              <SelectTrigger className="h-7 w-auto min-w-[96px] whitespace-nowrap gap-1.5 px-2.5 text-[11px] font-medium bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-[11px]">
                  Tất cả năm
                </SelectItem>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)} className="text-[11px]">
                    Năm {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent style={{ height: serviceChartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={casesByService} layout="vertical" margin={{ left: 6, right: 32 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  interval={0}
                  width={165}
                  tick={{ fontSize: 10 }}
                />
                <Tooltip />
                <Bar dataKey="value" name="Số lượng" fill="#0EA5E9" radius={[0, 4, 4, 0]}>
                  <LabelList dataKey="value" position="right" style={{ fontSize: 10, fill: '#334155', fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* 2 biểu đồ tròn cuối cùng: Trạng thái Thanh toán & Trạng thái xử lý */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Trạng thái Thanh toán</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={casesByPaymentStatus}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="46%"
                  outerRadius={82}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {casesByPaymentStatus.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: number) => [`${val} hồ sơ`, 'Số lượng']} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Trạng thái xử lý</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={casesByFilingStatus}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="46%"
                  outerRadius={82}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {casesByFilingStatus.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: number) => [`${val} hồ sơ`, 'Số lượng']} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
