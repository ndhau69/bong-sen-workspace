-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0011: TAX REPORTS & BCTC TRACKING
-- ============================================================================

-- 1. Bảng định nghĩa các giá trị trạng thái (pill có màu) cho Báo cáo Thuế / BCTC
CREATE TABLE IF NOT EXISTS public.tax_report_status_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE,
  bg_color text NOT NULL DEFAULT '#e2e8f0',
  text_color text NOT NULL DEFAULT '#334155',
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Bảng định nghĩa các cột theo dõi tùy chỉnh (VD: Q3/26, BCT Q4, BCTC 2026, Note...)
CREATE TABLE IF NOT EXISTS public.tax_report_columns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  column_key text NOT NULL UNIQUE,
  label text NOT NULL,
  field_type text NOT NULL DEFAULT 'status_select' CHECK (
    field_type IN ('status_select', 'select', 'text', 'textarea', 'date', 'number')
  ),
  is_visible boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Bảng lưu dữ liệu tracking theo từng khách hàng (tự động gắn với customers.id)
CREATE TABLE IF NOT EXISTS public.customer_tax_tracking (
  customer_id uuid PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE,
  values jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_tax_report_status_options_updated_at
  BEFORE UPDATE ON public.tax_report_status_options
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_tax_report_columns_updated_at
  BEFORE UPDATE ON public.tax_report_columns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_customer_tax_tracking_updated_at
  BEFORE UPDATE ON public.customer_tax_tracking
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tax_report_status_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_report_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_tax_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users read tax status options"
  ON public.tax_report_status_options FOR SELECT TO authenticated USING (true);

CREATE POLICY "Staff manage tax status options"
  ON public.tax_report_status_options FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated users read tax report columns"
  ON public.tax_report_columns FOR SELECT TO authenticated USING (true);

CREATE POLICY "Staff manage tax report columns"
  ON public.tax_report_columns FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated users read customer tax tracking"
  ON public.customer_tax_tracking FOR SELECT TO authenticated USING (true);

CREATE POLICY "Staff manage customer tax tracking"
  ON public.customer_tax_tracking FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

-- 4. Seed 6 giá trị trạng thái mặc định theo bảng màu chuẩn
INSERT INTO public.tax_report_status_options (label, bg_color, text_color, sort_order, is_active) VALUES
  ('Đã nộp', '#bae6fd', '#1e3a8a', 1, true),
  ('Từ chối', '#fef08a', '#854d0e', 2, true),
  ('Không cần', '#fca5a5', '#7f1d1d', 3, true),
  ('Chấp nhận', '#bbf7d0', '#14532d', 4, true),
  ('Chưa nộp', '#e2e8f0', '#334155', 5, true),
  ('Chờ chấp nhận', '#78350f', '#ffffff', 6, true)
ON CONFLICT (label) DO NOTHING;

-- 5. Seed các cột tracking ban đầu (BCT Quý, BCTC, Note)
INSERT INTO public.tax_report_columns (column_key, label, field_type, is_visible, sort_order, options) VALUES
  ('bct_q3_26', 'Q3/26', 'status_select', true, 1, '[]'::jsonb),
  ('bct_q4_26', 'BCT Q4', 'status_select', true, 2, '[]'::jsonb),
  ('bctc_2026', 'BCTC 2026', 'status_select', true, 3, '[]'::jsonb),
  ('note', 'Note', 'text', true, 4, '[]'::jsonb)
ON CONFLICT (column_key) DO NOTHING;

-- 6. Thêm phân quyền màn hình 'tax_reports' cho các vai trò
INSERT INTO public.role_screen_permissions (role, screen_key, is_visible) VALUES
  ('admin', 'tax_reports', true),
  ('manager', 'tax_reports', true),
  ('staff', 'tax_reports', true),
  ('accountant', 'tax_reports', true)
ON CONFLICT (role, screen_key) DO NOTHING;
