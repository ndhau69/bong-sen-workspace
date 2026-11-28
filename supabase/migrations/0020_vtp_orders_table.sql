-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0020: TẠO ĐƠN VIETTEL POST (VTP_ORDERS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.vtp_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL,
  groupaddress_id bigint,
  sender_fullname text NOT NULL,
  sender_phone text NOT NULL,
  sender_address text NOT NULL,
  receiver_fullname text NOT NULL,
  receiver_phone text NOT NULL,
  receiver_address text NOT NULL,
  product_name text NOT NULL DEFAULT 'HĐ',
  product_quantity int NOT NULL DEFAULT 1,
  product_weight int NOT NULL DEFAULT 100,
  product_type text NOT NULL DEFAULT 'TH',
  order_service text NOT NULL DEFAULT 'VCN',
  order_payment int NOT NULL DEFAULT 1,
  money_collection numeric(15, 0) NOT NULL DEFAULT 0,
  money_total numeric(15, 0) NOT NULL DEFAULT 0,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  notes text,
  vtp_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vtp_orders_number ON public.vtp_orders (order_number);
CREATE INDEX IF NOT EXISTS idx_vtp_orders_created_at ON public.vtp_orders (created_at DESC);

CREATE TRIGGER trg_vtp_orders_updated_at
  BEFORE UPDATE ON public.vtp_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.vtp_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "All active roles read vtp_orders"
  ON public.vtp_orders FOR SELECT TO authenticated
  USING (public.current_user_role() IS NOT NULL);

CREATE POLICY "All active roles manage vtp_orders"
  ON public.vtp_orders FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

INSERT INTO public.role_screen_permissions (role, screen_key, is_visible) VALUES
  ('admin', 'viettel_post', true),
  ('manager', 'viettel_post', true),
  ('staff', 'viettel_post', true),
  ('accountant', 'viettel_post', true)
ON CONFLICT (role, screen_key) DO NOTHING;
