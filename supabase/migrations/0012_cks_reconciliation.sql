-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0012: ĐỐI SOÁT CKS - HĐĐT
-- ============================================================================

-- 1. Droplist Dịch vụ (có màu pill, user tự định nghĩa)
CREATE TABLE IF NOT EXISTS public.cks_service_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE,
  bg_color text NOT NULL DEFAULT '#e2e8f0',
  text_color text NOT NULL DEFAULT '#334155',
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Droplist Trạng thái đối soát (có màu pill, user tự định nghĩa)
CREATE TABLE IF NOT EXISTS public.cks_status_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE,
  bg_color text NOT NULL DEFAULT '#e2e8f0',
  text_color text NOT NULL DEFAULT '#334155',
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Cấu hình cột động cho Đối soát CKS - HĐĐT
CREATE TABLE IF NOT EXISTS public.cks_reconciliation_columns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  column_key text NOT NULL UNIQUE,
  label text NOT NULL,
  field_type text NOT NULL DEFAULT 'text' CHECK (
    field_type IN ('service_select', 'status_select', 'select', 'currency', 'number', 'date', 'text', 'textarea')
  ),
  is_system boolean NOT NULL DEFAULT false,
  is_visible boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Bảng dữ liệu các dòng đối soát CKS - HĐĐT
CREATE TABLE IF NOT EXISTS public.cks_reconciliation_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  row_order serial,
  billing_month text,
  service_name text,
  status text,
  amount numeric(15, 0) NOT NULL DEFAULT 0,
  payment_date date,
  notes text,
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cks_records_month ON public.cks_reconciliation_records (billing_month);
CREATE INDEX IF NOT EXISTS idx_cks_records_service ON public.cks_reconciliation_records (service_name);
CREATE INDEX IF NOT EXISTS idx_cks_records_status ON public.cks_reconciliation_records (status);

CREATE TRIGGER trg_cks_service_options_updated_at
  BEFORE UPDATE ON public.cks_service_options
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cks_status_options_updated_at
  BEFORE UPDATE ON public.cks_status_options
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cks_reconciliation_columns_updated_at
  BEFORE UPDATE ON public.cks_reconciliation_columns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cks_reconciliation_records_updated_at
  BEFORE UPDATE ON public.cks_reconciliation_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.cks_service_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cks_status_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cks_reconciliation_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cks_reconciliation_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read cks service options"
  ON public.cks_service_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage cks service options"
  ON public.cks_service_options FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated read cks status options"
  ON public.cks_status_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage cks status options"
  ON public.cks_status_options FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated read cks columns"
  ON public.cks_reconciliation_columns FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage cks columns"
  ON public.cks_reconciliation_columns FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated read cks records"
  ON public.cks_reconciliation_records FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage cks records"
  ON public.cks_reconciliation_records FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

-- 5. Seed giá trị Dịch vụ mặc định theo ảnh mẫu
INSERT INTO public.cks_service_options (label, bg_color, text_color, sort_order, is_active) VALUES
  ('Hóa đơn CyberBill', '#e9d5ff', '#6b21a8', 1, true),
  ('CKS ICA', '#fed7aa', '#9a3412', 2, true),
  ('CKS Viettel', '#bae6fd', '#1e3a8a', 3, true),
  ('CKS VNPT', '#bbf7d0', '#14532d', 4, true),
  ('Hóa đơn MISA', '#fef08a', '#854d0e', 5, true)
ON CONFLICT (label) DO NOTHING;

-- 6. Seed giá trị Trạng thái mặc định theo ảnh mẫu
INSERT INTO public.cks_status_options (label, bg_color, text_color, sort_order, is_active) VALUES
  ('Đã thanh toán', '#bbf7d0', '#14532d', 1, true),
  ('Chưa thanh toán', '#fef08a', '#854d0e', 2, true),
  ('Chờ đối soát', '#bae6fd', '#1e3a8a', 3, true),
  ('Hủy', '#fca5a5', '#7f1d1d', 4, true)
ON CONFLICT (label) DO NOTHING;

-- 7. Seed 6 cột chuẩn theo tab CKS_HĐĐT
INSERT INTO public.cks_reconciliation_columns (column_key, label, field_type, is_system, is_visible, sort_order, options) VALUES
  ('billing_month', 'Tháng', 'text', true, true, 1, '[]'::jsonb),
  ('service_name', 'Dịch vụ', 'service_select', true, true, 2, '[]'::jsonb),
  ('status', 'Trạng thái', 'status_select', true, true, 3, '[]'::jsonb),
  ('amount', 'Tổng tiền Thanh toán', 'currency', true, true, 4, '[]'::jsonb),
  ('payment_date', 'Ngày thanh toán', 'date', true, true, 5, '[]'::jsonb),
  ('notes', 'Ghi chú', 'text', true, true, 6, '[]'::jsonb)
ON CONFLICT (column_key) DO NOTHING;

-- 8. Seed 2 dòng dữ liệu hiện có từ Sheet CKS_HĐĐT
INSERT INTO public.cks_reconciliation_records (billing_month, service_name, status, amount, payment_date, notes)
SELECT v.billing_month, v.service_name, v.status, v.amount, v.payment_date::date, v.notes
FROM (VALUES
  ('10', 'Hóa đơn CyberBill', 'Đã thanh toán', 704160, '2026-11-13', NULL),
  ('10', 'CKS ICA', 'Đã thanh toán', 588000, '2026-11-13', NULL)
) AS v(billing_month, service_name, status, amount, payment_date, notes)
WHERE NOT EXISTS (SELECT 1 FROM public.cks_reconciliation_records);

-- 9. Phân quyền màn hình 'cks_reconciliation'
INSERT INTO public.role_screen_permissions (role, screen_key, is_visible) VALUES
  ('admin', 'cks_reconciliation', true),
  ('manager', 'cks_reconciliation', true),
  ('staff', 'cks_reconciliation', true),
  ('accountant', 'cks_reconciliation', true)
ON CONFLICT (role, screen_key) DO NOTHING;
