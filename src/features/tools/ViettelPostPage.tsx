import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Package,
  PlugZap,
  Search,
  Send,
  Sparkles,
  Trash2,
  Truck,
  Wallet
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDateTime } from '@/lib/formatters'
import {
  VTP_QUICK_TEMPLATE,
  isVtpTemplatePlaceholder,
  parseVtpQuickInput
} from './vtpParser'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import type { VtpOrder } from '@/types/database'

const DEFAULT_SENDER = {
  GROUPADDRESS_ID: 30118557,
  NAME: 'CÔNG TY ANH QUANG HUY',
  PHONE: '0905375891',
  ADDRESS: 'Số 16 ĐƯỜNG Nhơn Hoà 20, P.Hòa An, Q.Cẩm Lệ, TP.Đà Nẵng'
}

export function ViettelPostPage() {
  const queryClient = useQueryClient()

  const [quickInput, setQuickInput] = useState(VTP_QUICK_TEMPLATE)
  const [search, setSearch] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<VtpOrder | null>(null)
  const [lastCreated, setLastCreated] = useState<VtpOrder | null>(null)
  const [connectionInfo, setConnectionInfo] = useState<{
    ok: boolean
    message: string
  } | null>(null)

  const { data: orders = [], isLoading: loadingOrders } = useQuery({
    queryKey: ['vtp-orders'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('vtp_orders')
        .select('*, creator:profiles(id, full_name)')
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return (data || []) as VtpOrder[]
    }
  })

  const parsedPreview = useMemo(() => {
    const p = parseVtpQuickInput(quickInput)
    if (!p || isVtpTemplatePlaceholder(p)) return null
    return p
  }, [quickInput])

  const createOrderMutation = useMutation({
    mutationFn: async () => {
      const parsed = parseVtpQuickInput(quickInput)
      if (!parsed || isVtpTemplatePlaceholder(parsed)) {
        throw new Error(
          'Vui lòng nhập đúng thông tin theo mẫu: [Tên] - [SĐT] - [Địa chỉ] [Nội dung hàng hóa]'
        )
      }

      const { data, error } = await supabase.functions.invoke('viettelpost-order', {
        body: {
          action: 'create_order',
          groupaddress_id: DEFAULT_SENDER.GROUPADDRESS_ID,
          sender_fullname: DEFAULT_SENDER.NAME,
          sender_phone: DEFAULT_SENDER.PHONE,
          sender_address: DEFAULT_SENDER.ADDRESS,
          receiver_fullname: parsed.receiverName,
          receiver_phone: parsed.receiverPhone,
          receiver_address: parsed.receiverAddress,
          product_name: parsed.productName || 'HĐ',
          product_quantity: 1,
          product_weight: 100,
          product_type: 'TH',
          order_service: 'VCN',
          order_payment: 1,
          money_collection: 0
        }
      })
      if (error) throw new Error(error.message || 'Không gọi được API tạo đơn Viettel Post')
      if (data?.error) throw new Error(data.error)
      return data.order as VtpOrder
    },
    onSuccess: (created) => {
      toast.success(`Đã tạo đơn Viettel Post: ${created.order_number}`)
      setLastCreated(created)
      setQuickInput(VTP_QUICK_TEMPLATE)
      queryClient.invalidateQueries({ queryKey: ['vtp-orders'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const checkConnectionMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('viettelpost-order', {
        body: { action: 'list_inventories' }
      })
      if (error) throw new Error(error.message || 'Không gọi được Edge Function viettelpost-order')
      if (data?.error) throw new Error(data.error)
      const list = Array.isArray(data?.inventories) ? data.inventories : []
      return list as Array<{
        groupaddressId?: number
        name?: string
        phone?: string
        GROUPADDRESS_ID?: number
        NAME?: string
        PHONE?: string
      }>
    },
    onSuccess: (list) => {
      const normalized = list.map((i) => ({
        id: i.groupaddressId ?? i.GROUPADDRESS_ID ?? 0,
        name: i.name ?? i.NAME ?? '',
        phone: i.phone ?? i.PHONE ?? ''
      }))
      const defaultInv = normalized.find((i) => i.id === DEFAULT_SENDER.GROUPADDRESS_ID) || normalized[0]
      const msg = `Kết nối Viettel Post thành công (${normalized.length} kho gửi${
        defaultInv ? ` — mặc định: ${defaultInv.name} / ${defaultInv.phone}` : ''
      }).`
      setConnectionInfo({ ok: true, message: msg })
      toast.success(msg)
    },
    onError: (err: Error) => {
      setConnectionInfo({ ok: false, message: err.message })
      toast.error(err.message)
    }
  })

  const deleteOrderMutation = useMutation({
    mutationFn: async (order: VtpOrder) => {
      const { error } = await supabase.from('vtp_orders').delete().eq('id', order.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa lịch sử vận đơn')
      queryClient.invalidateQueries({ queryKey: ['vtp-orders'] })
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return orders
    return orders.filter(
      (o) =>
        o.order_number.toLowerCase().includes(q) ||
        o.receiver_fullname.toLowerCase().includes(q) ||
        o.receiver_phone.toLowerCase().includes(q) ||
        o.receiver_address.toLowerCase().includes(q) ||
        o.product_name.toLowerCase().includes(q) ||
        o.sender_fullname.toLowerCase().includes(q)
    )
  }, [orders, search])

  const totals = useMemo(() => {
    let totalFee = 0
    for (const o of filtered) {
      totalFee += Number(o.money_total) || 0
    }
    return { count: filtered.length, totalFee }
  }, [filtered])

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`Đã copy ${label}: ${text}`)
    } catch {
      toast.error('Không copy được vào clipboard')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            Tạo đơn Viettel Post
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Mặc định: {DEFAULT_SENDER.NAME} ({DEFAULT_SENDER.PHONE}) • Hàng hóa HĐ (hoặc nhập cuối dòng), 100g, Thư (TH), VCN, COD 0đ.
          </p>
          <p className="text-[11px] text-amber-700 mt-0.5 font-medium">
            Lưu ý: tính năng này chỉ tạo đơn từ người gửi Công ty Anh Quang Huy, tạo các đơn khác vô Viettel Post tạo thủ công như bình thường
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="whitespace-nowrap self-start sm:self-auto"
          disabled={checkConnectionMutation.isPending}
          onClick={() => checkConnectionMutation.mutate()}
        >
          <PlugZap className="h-3.5 w-3.5" />
          {checkConnectionMutation.isPending ? 'Đang kiểm tra...' : 'Kiểm tra kết nối VTP'}
        </Button>
      </div>

      {connectionInfo && (
        <Card
          className={
            connectionInfo.ok
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-red-300 bg-red-50/70'
          }
        >
          <CardContent className="px-3 py-2 text-xs flex items-center justify-between gap-2">
            <span className={connectionInfo.ok ? 'text-emerald-900 font-medium' : 'text-red-800 font-medium'}>
              {connectionInfo.message}
            </span>
          </CardContent>
        </Card>
      )}

      {/* Kết quả đơn vừa tạo */}
      {lastCreated && (
        <Card className="border-emerald-300 bg-emerald-50/70">
          <CardContent className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <div>
                <span className="font-semibold text-emerald-900">
                  Tạo đơn thành công — Mã vận đơn:{' '}
                  <span className="font-mono text-sm text-emerald-700">{lastCreated.order_number}</span>
                </span>
                <div className="text-[11px] text-emerald-800">
                  {lastCreated.receiver_fullname} ({lastCreated.receiver_phone}) • {lastCreated.receiver_address} • Hàng:{' '}
                  <strong>{lastCreated.product_name}</strong> ({lastCreated.product_weight}g, {lastCreated.product_type}, {lastCreated.order_service}) • Cước:{' '}
                  <strong>{formatCurrency(lastCreated.money_total)}</strong>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs bg-white"
                onClick={() => copyText(lastCreated.order_number, 'mã vận đơn')}
              >
                <Copy className="h-3 w-3" />
                Copy mã
              </Button>
              <a
                href={`https://viettelpost.vn/tra-cuu-hanh-trinh-don-hang?id=${lastCreated.order_number}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 h-7 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3 w-3" />
                Tra cứu VTP
              </a>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Nhập nhanh 1 dòng */}
      <Card>
        <CardHeader className="py-2 px-3 border-b border-slate-100">
          <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Nhập nhanh 1 dòng
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3 space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              createOrderMutation.mutate()
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <Input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              className="h-9 text-xs bg-white flex-1 font-medium"
            />
            <Button
              type="submit"
              size="sm"
              className="h-9 px-4 whitespace-nowrap"
              disabled={createOrderMutation.isPending}
            >
              <Send className="h-3.5 w-3.5" />
              {createOrderMutation.isPending ? 'Đang tạo đơn...' : 'Tạo đơn Viettel Post'}
            </Button>
          </form>

          <p className="text-[11px] text-slate-500">
            Ví dụ mẫu:{' '}
            <span className="font-mono text-slate-600 select-all">
              [Nhi] - [0905245298] - [16 Nhơn Hòa 20, An Khê, Đà Nẵng] [Hóa đơn 502 + HĐVC]
            </span>
          </p>

          {parsedPreview && (
            <div className="text-[11px] text-slate-600 bg-blue-50/60 border border-blue-100 rounded-md px-2.5 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <strong>Người nhận:</strong> {parsedPreview.receiverName}
              </span>
              <span>
                <strong>SĐT:</strong> <span className="font-mono">{parsedPreview.receiverPhone}</span>
              </span>
              <span>
                <strong>Địa chỉ:</strong> {parsedPreview.receiverAddress}
              </span>
              <span>
                <strong>Hàng hóa:</strong>{' '}
                <span className="text-primary font-semibold">{parsedPreview.productName || 'HĐ'}</span>
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* KPI tổng hợp */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Tổng đơn đã tạo</div>
              <div className="text-base font-bold text-slate-900">{totals.count}</div>
            </div>
            <Package className="h-5 w-5 text-blue-500/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Tổng cước Viettel Post</div>
              <div className="text-base font-bold text-slate-900">{formatCurrency(totals.totalFee)}</div>
            </div>
            <Wallet className="h-5 w-5 text-emerald-500/70" />
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="space-y-0 py-1.5 px-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <CardTitle className="text-xs font-semibold">Lịch sử vận đơn Viettel Post ({filtered.length})</CardTitle>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Tìm mã vận đơn, người nhận, SĐT, hàng hóa..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0 max-h-[60vh] overflow-auto">
          <table className="w-full text-left border-separate border-spacing-0">
            <thead className="text-[10px] text-slate-600 uppercase">
              <tr>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Thời gian</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Mã vận đơn</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Người gửi</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Người nhận</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Địa chỉ nhận</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Hàng hóa</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Dịch vụ</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-right whitespace-nowrap">COD</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-right whitespace-nowrap">Cước</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 whitespace-nowrap">Người tạo</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-2 py-1.5 text-center whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="text-[10px] leading-tight [&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
              {loadingOrders ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-xs text-slate-400">
                    Đang tải lịch sử vận đơn...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-xs text-slate-400">
                    Chưa có vận đơn nào
                  </td>
                </tr>
              ) : (
                filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-500">
                      {formatDateTime(o.created_at)}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => copyText(o.order_number, 'mã vận đơn')}
                        className="font-mono font-bold text-primary hover:underline"
                        title="Bấm để copy mã vận đơn"
                      >
                        {o.order_number}
                      </button>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-700">
                      <div className="font-medium">{o.sender_fullname}</div>
                      <div className="text-[9px] text-slate-400 font-mono">{o.sender_phone}</div>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{o.receiver_fullname}</div>
                      <div className="text-[9px] text-slate-500 font-mono">{o.receiver_phone}</div>
                    </td>
                    <td className="px-2 py-1.5 max-w-[240px] text-slate-700">{o.receiver_address}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{o.product_name}</span>
                      <div className="text-[9px] text-slate-400">
                        {o.product_weight}g • {o.product_type}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                        {o.order_service}
                      </Badge>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono whitespace-nowrap">
                      {formatCurrency(o.money_collection)}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap">
                      {formatCurrency(o.money_total)}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-600">
                      {o.creator?.full_name || '—'}
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5"
                          title="Copy mã vận đơn"
                          onClick={() => copyText(o.order_number, 'mã vận đơn')}
                        >
                          <Copy className="h-3 w-3 text-slate-600" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5"
                          title="Xóa bản ghi vận đơn"
                          onClick={() => setDeleteTarget(o)}
                        >
                          <Trash2 className="h-3 w-3 text-red-500" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Xác nhận xóa vận đơn"
        description={`Bạn có chắc muốn xóa bản ghi vận đơn "${deleteTarget?.order_number}" (${deleteTarget?.receiver_fullname}) khỏi lịch sử Workspace?`}
        confirmText="Xóa bản ghi"
        loading={deleteOrderMutation.isPending}
        onConfirm={() => deleteTarget && deleteOrderMutation.mutate(deleteTarget)}
      />
    </div>
  )
}
