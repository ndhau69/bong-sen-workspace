// Edge Function: viettelpost-order
// Kết nối Viettel Post Partner API (LoginVTP, listInventory, createOrderNlp) an toàn qua Supabase Secrets.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const VTP_BASE = 'https://partner.viettelpost.vn/v2'

async function getVtpJwt(vtpToken: string): Promise<string> {
  const resp = await fetch(`${VTP_BASE}/user/LoginVTP`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: vtpToken }),
    signal: AbortSignal.timeout(10000),
  })
  const json = await resp.json()
  const jwt = json?.data?.token
  if (!jwt) {
    throw new Error(json?.message || 'Đăng nhập Viettel Post (LoginVTP) thất bại')
  }
  return jwt
}

function formatVtpOrderError(orderJson: Record<string, unknown>): string {
  const rawMsg = String(orderJson?.message || '')
  if (rawMsg.includes('Invalid RECEIVER_ADDRESS') || orderJson?.status === 204) {
    return `Địa chỉ người nhận chưa đầy đủ/chưa khớp địa bàn Viettel Post (${rawMsg || 'status 204'}). Vui lòng ghi rõ Phường/Xã, Quận/Huyện, Tỉnh/TP.`
  }
  return rawMsg || `Viettel Post từ chối tạo đơn (status: ${String(orderJson?.status ?? 'unknown')})`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Thiếu token xác thực' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const vtpToken = Deno.env.get('VTP_TOKEN')

    if (!vtpToken) {
      return new Response(
        JSON.stringify({ error: 'Chưa cấu hình secret VTP_TOKEN trong Supabase Edge Functions' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
      error: authErr,
    } = await callerClient.auth.getUser()
    if (authErr || !caller) {
      return new Response(JSON.stringify({ error: 'Phiên đăng nhập không hợp lệ' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)
    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('id, is_active, role')
      .eq('id', caller.id)
      .single()

    if (!callerProfile || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: 'Tài khoản không hoạt động hoặc không có quyền' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json()
    const { action } = body

    if (action === 'list_inventories') {
      const jwt = await getVtpJwt(vtpToken)
      const invResp = await fetch(`${VTP_BASE}/user/listInventory`, {
        method: 'GET',
        headers: { Token: jwt, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
      })
      const invJson = await invResp.json()
      if (invJson?.status !== 200 || !Array.isArray(invJson?.data)) {
        throw new Error(invJson?.message || 'Không tải được danh sách kho gửi Viettel Post')
      }
      const normalized = invJson.data.map((item: Record<string, unknown>) => ({
        groupaddressId: Number(item.groupaddressId ?? item.GROUPADDRESS_ID ?? 0),
        name: String(item.name ?? item.NAME ?? ''),
        phone: String(item.phone ?? item.PHONE ?? ''),
        address: String(item.address ?? item.ADDRESS ?? ''),
      }))
      return new Response(JSON.stringify({ inventories: normalized }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (action === 'create_order') {
      const senderFullname = String(body.sender_fullname || '').trim()
      const senderPhone = String(body.sender_phone || '').trim()
      const senderAddress = String(body.sender_address || '').trim()
      const receiverFullname = String(body.receiver_fullname || '').trim()
      const receiverPhone = String(body.receiver_phone || '').trim()
      const receiverAddress = String(body.receiver_address || '').trim()
      const productName = String(body.product_name || 'HĐ').trim() || 'HĐ'
      const productQuantity = Math.max(1, Number(body.product_quantity) || 1)
      const productWeight = Math.max(1, Number(body.product_weight) || 100)
      const productPrice = Math.max(0, Number(body.product_price) || 0)
      const productType = String(body.product_type || 'TH').trim() || 'TH'
      const orderService = String(body.order_service || 'VCN').trim() || 'VCN'
      const orderPayment = Number(body.order_payment) || 1
      const moneyCollection = Math.max(0, Number(body.money_collection) || 0)
      const groupAddressId = body.groupaddress_id ? Number(body.groupaddress_id) : 30118557
      const customerId = body.customer_id || null
      const notes = body.notes ? String(body.notes).trim() : null

      if (!senderFullname || !senderPhone || !senderAddress) {
        return new Response(JSON.stringify({ error: 'Vui lòng nhập đầy đủ thông tin Người gửi' }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      if (!receiverFullname || !receiverPhone || !receiverAddress) {
        return new Response(
          JSON.stringify({ error: 'Vui lòng nhập đầy đủ Tên, SĐT và Địa chỉ Người nhận' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      const jwt = await getVtpJwt(vtpToken)

      const payload: Record<string, unknown> = {
        SENDER_FULLNAME: senderFullname,
        SENDER_ADDRESS: senderAddress,
        SENDER_PHONE: senderPhone,
        RECEIVER_FULLNAME: receiverFullname,
        RECEIVER_ADDRESS: receiverAddress,
        RECEIVER_PHONE: receiverPhone,
        PRODUCT_NAME: productName,
        PRODUCT_QUANTITY: productQuantity,
        PRODUCT_PRICE: productPrice,
        PRODUCT_WEIGHT: productWeight,
        ORDER_PAYMENT: orderPayment,
        ORDER_SERVICE: orderService,
        PRODUCT_TYPE: productType,
        MONEY_COLLECTION: moneyCollection,
        GROUPADDRESS_ID: groupAddressId,
        PRODUCT_DETAIL: [
          {
            PRODUCT_NAME: productName,
            PRODUCT_QUANTITY: productQuantity,
            PRODUCT_PRICE: productPrice,
            PRODUCT_WEIGHT: productWeight,
          },
        ],
      }
      if (notes) payload.ORDER_NOTE = notes

      const orderResp = await fetch(`${VTP_BASE}/order/createOrderNlp`, {
        method: 'POST',
        headers: { Token: jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      })
      const orderJson = await orderResp.json()

      if (orderJson?.error || orderJson?.status !== 200 || !orderJson?.data?.ORDER_NUMBER) {
        return new Response(
          JSON.stringify({ error: formatVtpOrderError(orderJson || {}), vtp: orderJson }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      const vtpData = orderJson.data
      const moneyTotal = Number(vtpData.MONEY_TOTAL ?? vtpData.MONEY_TOTAL_FEE ?? 0) || 0

      const { data: savedOrder, error: dbErr } = await adminClient
        .from('vtp_orders')
        .insert({
          order_number: String(vtpData.ORDER_NUMBER),
          groupaddress_id: groupAddressId,
          sender_fullname: senderFullname,
          sender_phone: senderPhone,
          sender_address: senderAddress,
          receiver_fullname: receiverFullname,
          receiver_phone: receiverPhone,
          receiver_address: receiverAddress,
          product_name: productName,
          product_quantity: productQuantity,
          product_weight: productWeight,
          product_type: productType,
          order_service: orderService,
          order_payment: orderPayment,
          money_collection: moneyCollection,
          money_total: moneyTotal,
          customer_id: customerId,
          notes,
          vtp_response: orderJson,
          created_by: caller.id,
        })
        .select('*, creator:profiles(id, full_name)')
        .single()

      if (dbErr) throw dbErr

      return new Response(JSON.stringify({ order: savedOrder, vtp: orderJson }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ error: 'Hành động không hợp lệ' }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
