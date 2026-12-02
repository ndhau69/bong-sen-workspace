import { Fragment, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  HandCoins,
  Search,
  Trash2,
  Wallet
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate } from '@/lib/formatters'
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
import type { CasePillOption, ServiceCase } from '@/types/database'

interface SenderDebtSummary {
  sender: string
  totalReceivable: number
  paidAmount: number
  remainingAmount: number
  totalCases: number
  paidCases: number
  unpaidCases: number
  cases: ServiceCase[]
}

export function OtherServiceDebtPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('all')
  const [debtFilter, setDebtFilter] = useState<'all' | 'unpaid' | 'paid' | 'has_tg'>('all')
  const [expandedSender, setExpandedSender] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ServiceCase | null>(null)

  const { data: cases = [], isLoading } = useQuery({
    queryKey: ['other-debt-cases'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_cases')
        .select('*')
        .order('received_date', { ascending: false })
      if (error) throw error
      return (data || []) as ServiceCase[]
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

  const updatePaymentMutation = useMutation({
    mutationFn: async ({ id, payment_status }: { id: string; payment_status: string }) => {
      const { error } = await supabase
        .from('service_cases')
        .update({ payment_status })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã cập nhật TTTT')
      queryClient.invalidateQueries({ queryKey: ['other-debt-cases'] })
      queryClient.invalidateQueries({ queryKey: ['service-cases'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteCaseMutation = useMutation({
    mutationFn: async (c: ServiceCase) => {
      const { error } = await supabase.from('service_cases').delete().eq('id', c.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa hồ sơ khỏi công nợ & hệ thống')
      queryClient.invalidateQueries({ queryKey: ['other-debt-cases'] })
      queryClient.invalidateQueries({ queryKey: ['service-cases'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-cases'] })
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const yearOptions = useMemo(() => {
    const s = new Set<string>()
    for (const c of cases) {
      const y = (c.received_date || '').slice(0, 4)
      if (/^\d{4}$/.test(y)) s.add(y)
    }
    return Array.from(s).sort((a, b) => Number(b) - Number(a))
  }, [cases])

  const senderSummaries = useMemo(() => {
    const map = new Map<string, SenderDebtSummary>()

    for (const c of cases) {
      const sender = (c.info_sender || '').trim()
      if (!sender) continue
      if (yearFilter !== 'all') {
        const y = (c.received_date || '').slice(0, 4)
        if (y !== yearFilter) continue
      }

      const tg = Number(c.intermediary_price) || 0
      const isPaid = (c.payment_status || '').toLowerCase().includes('đã thanh toán')

      const cur = map.get(sender) || {
        sender,
        totalReceivable: 0,
        paidAmount: 0,
        remainingAmount: 0,
        totalCases: 0,
        paidCases: 0,
        unpaidCases: 0,
        cases: []
      }

      cur.totalReceivable += tg
      if (isPaid) {
        cur.paidAmount += tg
        cur.paidCases += 1
      } else {
        cur.remainingAmount += tg
        cur.unpaidCases += 1
      }
      cur.totalCases += 1
      cur.cases.push(c)
      map.set(sender, cur)
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.totalReceivable !== a.totalReceivable) {
        return b.totalReceivable - a.totalReceivable
      }
      if (b.remainingAmount !== a.remainingAmount) {
        return b.remainingAmount - a.remainingAmount
      }
      return b.totalCases - a.totalCases
    })
  }, [cases, yearFilter])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return senderSummaries.filter((row) => {
      if (debtFilter === 'unpaid' && row.remainingAmount <= 0) return false
      if (debtFilter === 'paid' && !(row.totalReceivable > 0 && row.remainingAmount === 0)) return false
      if (debtFilter === 'has_tg' && row.totalReceivable <= 0) return false
      if (!q) return true

      const companyMatch = row.cases.some((c) =>
        (c.company_name_display || '').toLowerCase().includes(q)
      )
      return row.sender.toLowerCase().includes(q) || companyMatch
    })
  }, [senderSummaries, search, debtFilter])

  const totals = useMemo(() => {
    let totalReceivable = 0
    let paidAmount = 0
    let remainingAmount = 0
    for (const r of filtered) {
      totalReceivable += r.totalReceivable
      paidAmount += r.paidAmount
      remainingAmount += r.remainingAmount
    }
    return { totalReceivable, paidAmount, remainingAmount }
  }, [filtered])

  const activePayments = useMemo(() => paymentOptions.filter((p) => p.is_active), [paymentOptions])
  const paymentStyleMap = useMemo(() => {
    const m = new Map<string, { bg: string; text: string }>()
    for (const o of paymentOptions) m.set(o.label, { bg: o.bg_color, text: o.text_color })
    return m
  }, [paymentOptions])

  const exportToExcel = () => {
    const rows = filtered.map((r, idx) => ({
      STT: idx + 1,
      'Người gửi': r.sender,
      'Số hồ sơ': r.totalCases,
      'Số tiền phải thu': r.totalReceivable,
      'Đã trả': r.paidAmount,
      'Còn lại': r.remainingAmount
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Cong_No_DV_KHAC')
    XLSX.writeFile(wb, `Cong_No_DV_KHAC_${new Date().toISOString().slice(0, 10)}.xlsx`)
    toast.success(`Đã xuất ${rows.length} dòng công nợ ra Excel`)
  }

  return (
    <div className="flex flex-col gap-2 lg:h-[calc(100vh-6.5rem)] lg:overflow-hidden">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <HandCoins className="h-5 w-5 text-primary" />
            Công nợ DV KHÁC
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tổng hợp công nợ trung gian (tính theo Giá TG) theo từng Người gửi từ mục Hồ sơ dịch vụ, sắp xếp theo tổng Giá TG cao nhất.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          <Button variant="outline" size="sm" className="whitespace-nowrap" onClick={exportToExcel}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* KPI tổng hợp công nợ */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2">
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Số tiền phải thu (Giá TG)</div>
              <div className="text-base font-bold text-slate-900">
                {formatCurrency(totals.totalReceivable)}
              </div>
            </div>
            <Wallet className="h-5 w-5 text-blue-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Đã trả</div>
              <div className="text-base font-bold text-emerald-700">
                {formatCurrency(totals.paidAmount)}
              </div>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Còn lại</div>
              <div className="text-base font-bold text-amber-600">
                {formatCurrency(totals.remainingAmount)}
              </div>
            </div>
            <HandCoins className="h-5 w-5 text-amber-500/70" />
          </CardContent>
        </Card>
      </div>

      {/* Bộ lọc gọn */}
      <Card className="shrink-0">
        <CardContent className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Tìm tên người gửi hoặc tên công ty..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs">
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
            value={debtFilter}
            onValueChange={(v) => setDebtFilter(v as 'all' | 'unpaid' | 'paid' | 'has_tg')}
          >
            <SelectTrigger className="h-7 w-full sm:w-auto whitespace-nowrap gap-1.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả người gửi</SelectItem>
              <SelectItem value="unpaid">Còn nợ (Còn lại &gt; 0)</SelectItem>
              <SelectItem value="has_tg">Có phát sinh Giá TG</SelectItem>
              <SelectItem value="paid">Đã trả đủ</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Bảng Công nợ theo Người gửi */}
      <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xs font-semibold">
            Công nợ theo Người gửi ({filtered.length} người)
          </CardTitle>
          <span className="text-[11px] text-slate-400">
            Bấm vào từng dòng để xem chi tiết hồ sơ &amp; cập nhật TTTT
          </span>
        </CardHeader>
        <CardContent className="p-0 max-h-[70vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
          <table className="w-full text-left border-separate border-spacing-0">
            <thead className="text-[10px] text-slate-600 uppercase">
              <tr>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 w-8 text-center font-semibold">#</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap font-semibold">Người gửi</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-center whitespace-nowrap font-semibold">Số hồ sơ</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-right whitespace-nowrap font-semibold">Số tiền phải thu</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-right whitespace-nowrap font-semibold">Đã trả</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-right whitespace-nowrap font-semibold">Còn lại</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-right whitespace-nowrap font-semibold">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="text-[10px] leading-tight [&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                    Đang tải dữ liệu công nợ...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                    Không có dữ liệu công nợ phù hợp
                  </td>
                </tr>
              ) : (
                filtered.map((row, idx) => {
                  const isExpanded = expandedSender === row.sender
                  return (
                    <Fragment key={row.sender}>
                      <tr
                        onClick={() => setExpandedSender(isExpanded ? null : row.sender)}
                        className="cursor-pointer hover:bg-slate-50/80"
                      >
                        <td className="px-2 py-1.5 text-center font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-2 py-1.5 font-semibold text-slate-900 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            {row.sender}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-center whitespace-nowrap text-slate-600">
                          <span className="font-semibold text-slate-800">{row.totalCases}</span>{' '}
                          <span className="text-[9px] text-slate-400">
                            ({row.paidCases} xong / {row.unpaidCases} chưa)
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {formatCurrency(row.totalReceivable)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono font-medium text-emerald-700 whitespace-nowrap">
                          {formatCurrency(row.paidAmount)}
                        </td>
                        <td
                          className={`px-2 py-1.5 text-right font-mono font-bold whitespace-nowrap ${
                            row.remainingAmount > 0 ? 'text-amber-600' : 'text-emerald-600'
                          }`}
                        >
                          {formatCurrency(row.remainingAmount)}
                        </td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap text-primary font-medium">
                          {isExpanded ? 'Thu gọn' : 'Xem hồ sơ'}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={7} className="px-4 py-2">
                            <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
                              <table className="w-full text-left">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[9px] text-slate-500 uppercase">
                                  <tr>
                                    <th className="px-2 py-1">Thao tác</th>
                                    <th className="px-2 py-1">Ngày</th>
                                    <th className="px-2 py-1">Loại</th>
                                    <th className="px-2 py-1">Công ty</th>
                                    <th className="px-2 py-1">Trạng thái</th>
                                    <th className="px-2 py-1 text-right">Giá TG</th>
                                    <th className="px-2 py-1">TTTT</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-[9px]">
                                  {row.cases.map((c) => {
                                    const pStyle = c.payment_status
                                      ? paymentStyleMap.get(c.payment_status)
                                      : undefined
                                    return (
                                      <tr key={c.id} className="hover:bg-slate-50">
                                        <td className="px-2 py-0.5 whitespace-nowrap">
                                          <div className="inline-flex items-center gap-0.5">
                                            <Button
                                              size="icon"
                                              variant="ghost"
                                              className="h-5 w-5"
                                              title="Mở chi tiết hồ sơ"
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                navigate(`/cases/${c.id}`)
                                              }}
                                            >
                                              <Eye className="h-3 w-3 text-slate-600" />
                                            </Button>
                                            <Button
                                              size="icon"
                                              variant="ghost"
                                              className="h-5 w-5"
                                              title="Xóa hồ sơ"
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                setDeleteTarget(c)
                                              }}
                                            >
                                              <Trash2 className="h-3 w-3 text-red-500" />
                                            </Button>
                                          </div>
                                        </td>
                                        <td className="px-2 py-0.5 font-mono text-slate-600 whitespace-nowrap">
                                          {formatDate(c.received_date)}
                                        </td>
                                        <td className="px-2 py-0.5 whitespace-nowrap text-slate-700">
                                          {c.service_type_label || '—'}
                                        </td>
                                        <td className="px-2 py-0.5 font-semibold text-slate-900 whitespace-nowrap">
                                          {c.company_name_display || '—'}
                                        </td>
                                        <td className="px-2 py-0.5 whitespace-nowrap text-slate-600">
                                          {c.filing_status || '—'}
                                        </td>
                                        <td className="px-2 py-0.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                                          {formatCurrency(c.intermediary_price)}
                                        </td>
                                        <td
                                          className="px-2 py-0.5 whitespace-nowrap"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <Select
                                            value={c.payment_status || 'Chưa thanh toán'}
                                            onValueChange={(v) =>
                                              updatePaymentMutation.mutate({
                                                id: c.id,
                                                payment_status: v
                                              })
                                            }
                                          >
                                            <SelectTrigger className="h-[22px] w-auto min-w-0 border-slate-200 bg-white px-1.5 py-0 text-[9px] gap-1 [&_svg]:h-3 [&_svg]:w-3">
                                              <SelectValue>
                                                <span
                                                  className="inline-flex items-center px-1.5 py-0 rounded-full text-[9px] leading-[15px] font-medium whitespace-nowrap"
                                                  style={{
                                                    backgroundColor: pStyle?.bg || '#e2e8f0',
                                                    color: pStyle?.text || '#334155'
                                                  }}
                                                >
                                                  {c.payment_status || 'Chưa thanh toán'}
                                                </span>
                                              </SelectValue>
                                            </SelectTrigger>
                                            <SelectContent>
                                              {activePayments.map((p) => (
                                                <SelectItem key={p.id} value={p.label}>
                                                  <span
                                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                                                    style={{
                                                      backgroundColor: p.bg_color,
                                                      color: p.text_color
                                                    }}
                                                  >
                                                    {p.label}
                                                  </span>
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                        </td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Xác nhận xóa hồ sơ"
        description={`Bạn có chắc muốn xóa hồ sơ "${deleteTarget?.company_name_display || deleteTarget?.case_code}"?`}
        confirmText="Xóa hồ sơ"
        loading={deleteCaseMutation.isPending}
        onConfirm={() => deleteTarget && deleteCaseMutation.mutate(deleteTarget)}
      />
    </div>
  )
}
