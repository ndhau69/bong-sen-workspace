import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as XLSX from 'xlsx'
import { Download, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { Permissions } from '@/lib/permissions'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import {
  BUSINESS_TYPE_LABELS,
  KANBAN_COLUMNS,
  KANBAN_STATUS_MAP,
  formatCurrency,
  formatDate,
  isOverdue
} from '@/lib/formatters'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { toast } from 'sonner'
import type { CaseStep, Customer, Profile, ServiceCase, ServiceItem } from '@/types/database'

export function ReportsPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const canViewFinance = Permissions.canViewFinance(profile?.role)

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [staffFilter, setStaffFilter] = useState('all')
  const [serviceFilter, setServiceFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [deleteCaseTarget, setDeleteCaseTarget] = useState<ServiceCase | null>(null)
  const [deleteCustomerTarget, setDeleteCustomerTarget] = useState<Customer | null>(null)

  const { data: staffList = [] } = useQuery({
    queryKey: ['staff-options'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, full_name').order('full_name')
      if (error) throw error
      return data as Pick<Profile, 'id' | 'full_name'>[]
    }
  })

  const { data: services = [] } = useQuery({
    queryKey: ['services-options'],
    queryFn: async () => {
      const { data, error } = await supabase.from('services').select('id, name').order('name')
      if (error) throw error
      return data as Pick<ServiceItem, 'id' | 'name'>[]
    }
  })

  const { data: cases = [] } = useQuery({
    queryKey: ['report-cases', canViewFinance],
    queryFn: async () => {
      const selectClause = canViewFinance
        ? '*, customer:customers(company_name, tax_code), service:services(name), assigned_staff:profiles!service_cases_assigned_staff_id_fkey(full_name), case_financials(*)'
        : '*, customer:customers(company_name, tax_code), service:services(name), assigned_staff:profiles!service_cases_assigned_staff_id_fkey(full_name)'
      const { data, error } = await supabase.from('service_cases').select(selectClause).order('received_date', { ascending: false })
      if (error) throw error
      return data as unknown as ServiceCase[]
    }
  })

  const { data: steps = [] } = useQuery({
    queryKey: ['report-steps'],
    queryFn: async () => {
      const { data, error } = await supabase.from('case_steps').select('id, case_id, status')
      if (error) throw error
      return data as Pick<CaseStep, 'id' | 'case_id' | 'status'>[]
    }
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['report-customers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*, assigned_staff:profiles!customers_assigned_staff_id_fkey(full_name)')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as Customer[]
    }
  })

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (fromDate && c.received_date < fromDate) return false
      if (toDate && c.received_date > toDate) return false
      if (staffFilter !== 'all' && c.assigned_staff_id !== staffFilter) return false
      if (serviceFilter !== 'all' && c.service_id !== serviceFilter) return false
      if (statusFilter !== 'all' && c.kanban_status !== statusFilter) return false
      return true
    })
  }, [cases, fromDate, toDate, staffFilter, serviceFilter, statusFilter])

  const progressByCase = useMemo(() => {
    const map = new Map<string, { done: number; total: number }>()
    for (const s of steps) {
      const cur = map.get(s.case_id) || { done: 0, total: 0 }
      cur.total += 1
      if (s.status === 'completed' || s.status === 'skipped') cur.done += 1
      map.set(s.case_id, cur)
    }
    return map
  }, [steps])

  const overdueCases = useMemo(
    () => filteredCases.filter((c) => isOverdue(c.due_date, c.kanban_status)),
    [filteredCases]
  )

  const staffPerformance = useMemo(() => {
    const map = new Map<string, { name: string; total: number; completed: number; overdue: number }>()
    for (const c of filteredCases) {
      const key = c.assigned_staff_id || 'unassigned'
      const cur = map.get(key) || {
        name: c.assigned_staff?.full_name || 'Chưa phân công',
        total: 0,
        completed: 0,
        overdue: 0
      }
      cur.total += 1
      if (c.kanban_status === 'completed') cur.completed += 1
      if (isOverdue(c.due_date, c.kanban_status)) cur.overdue += 1
      map.set(key, cur)
    }
    return Array.from(map.values())
  }, [filteredCases])

  const exportExcel = (filename: string, rows: Record<string, unknown>[]) => {
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCao')
    XLSX.writeFile(wb, `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  const deleteCaseMutation = useMutation({
    mutationFn: async (c: ServiceCase) => {
      const { error } = await supabase.from('service_cases').delete().eq('id', c.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa hồ sơ')
      queryClient.invalidateQueries({ queryKey: ['report-cases'] })
      queryClient.invalidateQueries({ queryKey: ['service-cases'] })
      queryClient.invalidateQueries({ queryKey: ['other-debt-cases'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-cases'] })
      setDeleteCaseTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteCustomerMutation = useMutation({
    mutationFn: async (c: Customer) => {
      const { error } = await supabase
        .from('customers')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', c.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã lưu trữ (xóa mềm) khách hàng')
      queryClient.invalidateQueries({ queryKey: ['report-customers'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      queryClient.invalidateQueries({ queryKey: ['tax-reports-active-customers'] })
      queryClient.invalidateQueries({ queryKey: ['debt-customers'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-customers-count'] })
      setDeleteCustomerTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  return (
    <div className="flex flex-col gap-2 lg:h-[calc(100vh-6.5rem)] lg:overflow-hidden">
      <div className="shrink-0">
        <h1 className="text-xl font-bold text-slate-900">Báo cáo &amp; Thống kê (Xuất Excel)</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Truy xuất báo cáo trực tiếp từ cơ sở dữ liệu theo khoảng thời gian, nhân viên, dịch vụ và trạng thái.
        </p>
      </div>

      {/* Bộ lọc */}
      <Card className="shrink-0">
        <CardContent className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
          <Input
            type="date"
            className="h-7 w-full sm:w-auto text-xs"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="Từ ngày"
          />
          <Input
            type="date"
            className="h-7 w-full sm:w-auto text-xs"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="Đến ngày"
          />
          <Select value={staffFilter} onValueChange={setStaffFilter}>
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[140px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Nhân viên" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả nhân viên</SelectItem>
              {staffList.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.full_name}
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
              {services.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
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
              {KANBAN_COLUMNS.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Tabs defaultValue="summary" className="flex flex-col flex-1 min-h-0">
        <TabsList className="shrink-0 w-fit">
          <TabsTrigger value="summary">Tổng hợp hồ sơ</TabsTrigger>
          <TabsTrigger value="progress">Tiến độ xử lý</TabsTrigger>
          <TabsTrigger value="overdue">Hồ sơ quá hạn ({overdueCases.length})</TabsTrigger>
          <TabsTrigger value="staff">Hiệu suất nhân viên</TabsTrigger>
          {canViewFinance && <TabsTrigger value="finance">Doanh thu &amp; Công nợ</TabsTrigger>}
          <TabsTrigger value="customers">Lịch sử tiếp nhận KH</TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="data-[state=active]:flex data-[state=active]:flex-col flex-1 min-h-0 mt-2">
          <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold">Tổng hợp hồ sơ ({filteredCases.length})</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportExcel(
                    'BaoCao_TongHopHoSo',
                    filteredCases.map((c) => ({
                      'Mã hồ sơ': c.case_code,
                      'Khách hàng': c.customer?.company_name,
                      'Dịch vụ': c.service?.name,
                      'Thủ tục': c.procedure_name,
                      'Nhân viên': c.assigned_staff?.full_name || '',
                      'Ngày nhận': c.received_date,
                      'Hạn hoàn thành': c.due_date || '',
                      'Trạng thái': KANBAN_STATUS_MAP[c.kanban_status].label
                    }))
                  )
                }
              >
                <Download className="h-4 w-4" /> Xuất Excel
              </Button>
            </CardHeader>
            <CardContent className="p-0 max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
              <table className="w-full text-xs text-left border-separate border-spacing-0">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Mã HS</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Khách hàng</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Dịch vụ</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Phụ trách</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Ngày nhận</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Trạng thái</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-2.5 text-center w-12">Xóa</th>
                  </tr>
                </thead>
                <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                  {filteredCases.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-semibold text-primary">{c.case_code}</td>
                      <td className="px-4 py-2.5">{c.customer?.company_name || c.company_name_display}</td>
                      <td className="px-4 py-2.5">{c.service?.name || c.service_type_label || '—'}</td>
                      <td className="px-4 py-2.5">{c.assigned_staff?.full_name || '—'}</td>
                      <td className="px-4 py-2.5">{formatDate(c.received_date)}</td>
                      <td className="px-4 py-2.5">{KANBAN_STATUS_MAP[c.kanban_status].label}</td>
                      <td className="px-2 py-2 text-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          title="Xóa hồ sơ"
                          onClick={() => setDeleteCaseTarget(c)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="progress" className="data-[state=active]:flex data-[state=active]:flex-col flex-1 min-h-0 mt-2">
          <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold">Tiến độ xử lý từng hồ sơ</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportExcel(
                    'BaoCao_TienDoHoSo',
                    filteredCases.map((c) => {
                      const pr = progressByCase.get(c.id) || { done: 0, total: 0 }
                      return {
                        'Mã hồ sơ': c.case_code,
                        'Khách hàng': c.customer?.company_name,
                        'Bước hoàn thành': `${pr.done}/${pr.total}`,
                        'Tỷ lệ (%)': pr.total ? Math.round((pr.done / pr.total) * 100) : 0
                      }
                    })
                  )
                }
              >
                <Download className="h-4 w-4" /> Xuất Excel
              </Button>
            </CardHeader>
            <CardContent className="p-0 max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
              <table className="w-full text-xs text-left border-separate border-spacing-0">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Mã HS</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Thủ tục</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Số bước xong</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Tiến độ</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-2.5 text-center w-12">Xóa</th>
                  </tr>
                </thead>
                <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                  {filteredCases.map((c) => {
                    const pr = progressByCase.get(c.id) || { done: 0, total: 0 }
                    const pct = pr.total ? Math.round((pr.done / pr.total) * 100) : 0
                    return (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-semibold text-primary">{c.case_code}</td>
                        <td className="px-4 py-2.5">{c.procedure_name}</td>
                        <td className="px-4 py-2.5">
                          {pr.done}/{pr.total}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{pct}%</td>
                        <td className="px-2 py-2 text-center">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            title="Xóa hồ sơ"
                            onClick={() => setDeleteCaseTarget(c)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="overdue" className="data-[state=active]:flex data-[state=active]:flex-col flex-1 min-h-0 mt-2">
          <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold text-red-700">Hồ sơ quá hạn ({overdueCases.length})</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportExcel(
                    'BaoCao_HoSoQuaHan',
                    overdueCases.map((c) => ({
                      'Mã hồ sơ': c.case_code,
                      'Khách hàng': c.customer?.company_name,
                      'Phụ trách': c.assigned_staff?.full_name || '',
                      'Hạn xử lý': c.due_date || '',
                      'Lý do chậm': c.delay_reason || ''
                    }))
                  )
                }
              >
                <Download className="h-4 w-4" /> Xuất Excel
              </Button>
            </CardHeader>
            <CardContent className="p-0 max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
              <table className="w-full text-xs text-left border-separate border-spacing-0">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Mã HS</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Khách hàng</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Phụ trách</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Deadline</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Trạng thái</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-2.5 text-center w-12">Xóa</th>
                  </tr>
                </thead>
                <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                  {overdueCases.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-semibold text-red-600">{c.case_code}</td>
                      <td className="px-4 py-2.5">{c.customer?.company_name || c.company_name_display}</td>
                      <td className="px-4 py-2.5">{c.assigned_staff?.full_name || '—'}</td>
                      <td className="px-4 py-2.5 text-red-600 font-semibold">{formatDate(c.due_date)}</td>
                      <td className="px-4 py-2.5">{KANBAN_STATUS_MAP[c.kanban_status].label}</td>
                      <td className="px-2 py-2 text-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          title="Xóa hồ sơ"
                          onClick={() => setDeleteCaseTarget(c)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="staff" className="data-[state=active]:flex data-[state=active]:flex-col flex-1 min-h-0 mt-2">
          <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold">Hiệu suất nhân viên</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportExcel(
                    'BaoCao_HieuSuatNhanVien',
                    staffPerformance.map((s) => ({
                      'Nhân viên': s.name,
                      'Tổng hồ sơ': s.total,
                      'Hoàn thành': s.completed,
                      'Quá hạn': s.overdue,
                      'Tỷ lệ hoàn thành (%)': s.total ? Math.round((s.completed / s.total) * 100) : 0
                    }))
                  )
                }
              >
                <Download className="h-4 w-4" /> Xuất Excel
              </Button>
            </CardHeader>
            <CardContent className="p-0 max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
              <table className="w-full text-xs text-left border-separate border-spacing-0">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Nhân viên</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-center">Tổng hồ sơ</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-center">Hoàn thành</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-center">Quá hạn</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-center">Tỷ lệ</th>
                  </tr>
                </thead>
                <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                  {staffPerformance.map((s) => (
                    <tr key={s.name}>
                      <td className="px-4 py-2.5 font-medium">{s.name}</td>
                      <td className="px-4 py-2.5 text-center">{s.total}</td>
                      <td className="px-4 py-2.5 text-center text-emerald-700 font-semibold">{s.completed}</td>
                      <td className="px-4 py-2.5 text-center text-red-600">{s.overdue}</td>
                      <td className="px-4 py-2.5 text-center font-semibold">
                        {s.total ? Math.round((s.completed / s.total) * 100) : 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {canViewFinance && (
          <TabsContent value="finance" className="data-[state=active]:flex data-[state=active]:flex-col flex-1 min-h-0 mt-2">
            <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row items-center justify-between">
                <CardTitle className="text-xs font-semibold">Doanh thu &amp; Công nợ</CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    exportExcel(
                      'BaoCao_DoanhThuCongNo',
                      filteredCases.map((c) => ({
                        'Mã hồ sơ': c.case_code,
                        'Khách hàng': c.customer?.company_name,
                        'Giá hợp đồng': c.case_financials?.contract_value || 0,
                        'Đã thu': c.case_financials?.paid_amount || 0,
                        'Công nợ còn lại': c.case_financials?.remaining_debt || 0,
                        'Chi phí phát sinh': c.case_financials?.incurred_cost || 0
                      }))
                    )
                  }
                >
                  <Download className="h-4 w-4" /> Xuất Excel
                </Button>
              </CardHeader>
              <CardContent className="p-0 max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
                <table className="w-full text-xs text-left border-separate border-spacing-0">
                  <thead className="text-slate-500 uppercase">
                    <tr>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Mã HS</th>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Khách hàng</th>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-right">Hợp đồng</th>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-right">Đã thu</th>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-right">Công nợ</th>
                      <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-2.5 text-center w-12">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                    {filteredCases.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-semibold text-primary">{c.case_code}</td>
                        <td className="px-4 py-2.5">{c.customer?.company_name || c.company_name_display}</td>
                        <td className="px-4 py-2.5 text-right">{formatCurrency(c.case_financials?.contract_value)}</td>
                        <td className="px-4 py-2.5 text-right text-emerald-700">
                          {formatCurrency(c.case_financials?.paid_amount)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-amber-600 font-semibold">
                          {formatCurrency(c.case_financials?.remaining_debt)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            title="Xóa hồ sơ"
                            onClick={() => setDeleteCaseTarget(c)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="customers" className="data-[state=active]:flex data-[state=active]:flex-col flex-1 min-h-0 mt-2">
          <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <CardHeader className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold">Lịch sử tiếp nhận khách hàng ({customers.length})</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportExcel(
                    'BaoCao_TiepNhanKhachHang',
                    customers.map((c) => ({
                      'Mã KH': c.customer_code,
                      'Tên doanh nghiệp': c.company_name,
                      'MST': c.tax_code || '',
                      'Loại hình': BUSINESS_TYPE_LABELS[c.business_type],
                      'Phụ trách': c.assigned_staff?.full_name || '',
                      'Ngày tiếp nhận': formatDate(c.created_at)
                    }))
                  )
                }
              >
                <Download className="h-4 w-4" /> Xuất Excel
              </Button>
            </CardHeader>
            <CardContent className="p-0 max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto">
              <table className="w-full text-xs text-left border-separate border-spacing-0">
                <thead className="text-slate-500 uppercase">
                  <tr>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Mã KH</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Doanh nghiệp</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">MST</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Loại hình</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Phụ trách</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-2.5">Ngày tạo</th>
                    <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-2.5 text-center w-12">Xóa</th>
                  </tr>
                </thead>
                <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-semibold">{c.customer_code}</td>
                      <td className="px-4 py-2.5">{c.company_name}</td>
                      <td className="px-4 py-2.5 font-mono">{c.tax_code || '—'}</td>
                      <td className="px-4 py-2.5">{BUSINESS_TYPE_LABELS[c.business_type]}</td>
                      <td className="px-4 py-2.5">{c.assigned_staff?.full_name || '—'}</td>
                      <td className="px-4 py-2.5">{formatDate(c.created_at)}</td>
                      <td className="px-2 py-2 text-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          title="Xóa khách hàng"
                          onClick={() => setDeleteCustomerTarget(c)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={Boolean(deleteCaseTarget)}
        onOpenChange={(o) => !o && setDeleteCaseTarget(null)}
        title="Xác nhận xóa hồ sơ"
        description={`Bạn có chắc muốn xóa hồ sơ "${deleteCaseTarget?.company_name_display || deleteCaseTarget?.case_code}"?`}
        confirmText="Xóa hồ sơ"
        loading={deleteCaseMutation.isPending}
        onConfirm={() => deleteCaseTarget && deleteCaseMutation.mutate(deleteCaseTarget)}
      />

      <ConfirmDialog
        open={Boolean(deleteCustomerTarget)}
        onOpenChange={(o) => !o && setDeleteCustomerTarget(null)}
        title="Xác nhận xóa khách hàng"
        description={`Bạn có chắc muốn lưu trữ khách hàng "${deleteCustomerTarget?.company_name}"?`}
        confirmText="Xóa khách hàng"
        loading={deleteCustomerMutation.isPending}
        onConfirm={() => deleteCustomerTarget && deleteCustomerMutation.mutate(deleteCustomerTarget)}
      />
    </div>
  )
}
