-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0014: HỒ SƠ DỊCH VỤ (DV KHÁC_2026) & CỘT ĐỘNG
-- ============================================================================

-- 1. Mở rộng bảng service_cases để hỗ trợ cấu trúc Sheet DV KHÁC_2026 + cột tùy chỉnh
ALTER TABLE public.service_cases
  ALTER COLUMN customer_id DROP NOT NULL,
  ALTER COLUMN service_id DROP NOT NULL;

ALTER TABLE public.service_cases
  ADD COLUMN IF NOT EXISTS row_order serial,
  ADD COLUMN IF NOT EXISTS service_type_label text,
  ADD COLUMN IF NOT EXISTS company_name_display text,
  ADD COLUMN IF NOT EXISTS filing_status text DEFAULT 'Mới nhận',
  ADD COLUMN IF NOT EXISTS quoted_price numeric(15, 0) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS intermediary_price numeric(15, 0) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_amount numeric(15, 0) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS profit_amount numeric(15, 0) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS info_sender text,
  ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'Chưa thanh toán',
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_cases_service_type_label ON public.service_cases (service_type_label);
CREATE INDEX IF NOT EXISTS idx_cases_filing_status ON public.service_cases (filing_status);
CREATE INDEX IF NOT EXISTS idx_cases_payment_status ON public.service_cases (payment_status);

-- Cập nhật trigger handle_new_service_case để chạy an toàn khi service_id NULL
CREATE OR REPLACE FUNCTION public.handle_new_service_case()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_default_price numeric(15,2) := 0;
  v_template_id uuid;
  v_step record;
  v_cursor_time timestamptz;
BEGIN
  IF NEW.service_id IS NOT NULL THEN
    SELECT default_price INTO v_default_price FROM public.services WHERE id = NEW.service_id;
  END IF;

  INSERT INTO public.case_financials (case_id, contract_value)
  VALUES (NEW.id, GREATEST(COALESCE(NULLIF(NEW.quoted_price, 0), v_default_price, 0), 0))
  ON CONFLICT (case_id) DO NOTHING;

  IF NEW.service_id IS NOT NULL THEN
    SELECT id INTO v_template_id
    FROM public.workflow_templates
    WHERE service_id = NEW.service_id AND is_active = true
    LIMIT 1;

    IF v_template_id IS NOT NULL THEN
      v_cursor_time := COALESCE(NEW.received_date::timestamptz, now());
      FOR v_step IN
        SELECT * FROM public.workflow_template_steps
        WHERE template_id = v_template_id
        ORDER BY step_order ASC
      LOOP
        v_cursor_time := v_cursor_time + make_interval(hours => v_step.default_duration_hours);
        INSERT INTO public.case_steps (
          case_id, step_order, title, description, assignee_id, due_date, status
        )
        VALUES (
          NEW.id,
          v_step.step_order,
          v_step.title,
          v_step.description,
          NEW.assigned_staff_id,
          v_cursor_time,
          CASE WHEN v_step.step_order = 1 THEN 'in_progress'::public.step_status ELSE 'todo'::public.step_status END
        );
      END LOOP;
    END IF;
  END IF;

  IF NEW.assigned_staff_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_id, type, title, message, entity_type, entity_id)
    VALUES (
      NEW.assigned_staff_id,
      'task_assigned',
      'Bạn được giao hồ sơ mới',
      'Hồ sơ ' || NEW.case_code || ' (' || NEW.procedure_name || ') đã được phân công cho bạn.',
      'case',
      NEW.id
    );
  END IF;

  RETURN NEW;
END;
$$;

-- 2. Các bảng droplist tự định nghĩa cho Hồ sơ dịch vụ: Loại dịch vụ, Trạng thái, TT Thanh toán
CREATE TABLE IF NOT EXISTS public.case_service_type_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE,
  bg_color text NOT NULL DEFAULT '#e2e8f0',
  text_color text NOT NULL DEFAULT '#334155',
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.case_filing_status_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE,
  bg_color text NOT NULL DEFAULT '#e2e8f0',
  text_color text NOT NULL DEFAULT '#334155',
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.case_payment_status_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE,
  bg_color text NOT NULL DEFAULT '#e2e8f0',
  text_color text NOT NULL DEFAULT '#334155',
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Bảng cấu hình cột động cho Hồ sơ dịch vụ
CREATE TABLE IF NOT EXISTS public.case_column_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  column_key text NOT NULL UNIQUE,
  label text NOT NULL,
  field_type text NOT NULL DEFAULT 'text' CHECK (
    field_type IN ('type_select', 'filing_select', 'payment_select', 'select', 'currency', 'number', 'date', 'text', 'textarea')
  ),
  is_system boolean NOT NULL DEFAULT false,
  is_visible boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_case_service_type_options_updated_at
  BEFORE UPDATE ON public.case_service_type_options
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_case_filing_status_options_updated_at
  BEFORE UPDATE ON public.case_filing_status_options
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_case_payment_status_options_updated_at
  BEFORE UPDATE ON public.case_payment_status_options
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_case_column_configs_updated_at
  BEFORE UPDATE ON public.case_column_configs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.case_service_type_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_filing_status_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_payment_status_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_column_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read case service types"
  ON public.case_service_type_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage case service types"
  ON public.case_service_type_options FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated read case filing statuses"
  ON public.case_filing_status_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage case filing statuses"
  ON public.case_filing_status_options FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated read case payment statuses"
  ON public.case_payment_status_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage case payment statuses"
  ON public.case_payment_status_options FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Authenticated read case column configs"
  ON public.case_column_configs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage case column configs"
  ON public.case_column_configs FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

-- 4. Seed 14 Loại dịch vụ theo đúng ảnh mẫu
INSERT INTO public.case_service_type_options (label, bg_color, text_color, sort_order, is_active) VALUES
  ('Thành lập Doanh nghiệp', '#bae6fd', '#0369a1', 1, true),
  ('Chữ ký số', '#fef08a', '#854d0e', 2, true),
  ('Hóa đơn điện tử', '#ccfbf1', '#115e59', 3, true),
  ('Thay đổi ĐKKD', '#c7d2fe', '#3730a3', 4, true),
  ('Thành lập ĐĐKD', '#fed7aa', '#9a3412', 5, true),
  ('Giấy phép vận tải', '#581c87', '#ffffff', 6, true),
  ('Giải thể', '#1d4ed8', '#ffffff', 7, true),
  ('Tăng vốn', '#b91c1c', '#ffffff', 8, true),
  ('Giảm vốn', '#155e75', '#ffffff', 9, true),
  ('Đổi SĐT', '#78350f', '#ffffff', 10, true),
  ('Tạm ngưng', '#e9d5ff', '#6b21a8', 11, true),
  ('VPĐD', '#334155', '#ffffff', 12, true),
  ('Chuyển đổi loại hình DN', '#166534', '#ffffff', 13, true),
  ('TL Chi nhánh', '#e2e8f0', '#334155', 14, true)
ON CONFLICT (label) DO NOTHING;

-- 5. Seed Trạng thái nộp hồ sơ
INSERT INTO public.case_filing_status_options (label, bg_color, text_color, sort_order, is_active) VALUES
  ('Hoàn tất', '#bbf7d0', '#14532d', 1, true),
  ('Đã nộp', '#bae6fd', '#1e3a8a', 2, true),
  ('Mới nhận', '#fef08a', '#854d0e', 3, true),
  ('Gửi KH ký', '#e9d5ff', '#6b21a8', 4, true)
ON CONFLICT (label) DO NOTHING;

-- 6. Seed TT Thanh toán
INSERT INTO public.case_payment_status_options (label, bg_color, text_color, sort_order, is_active) VALUES
  ('Đã thanh toán', '#bbf7d0', '#14532d', 1, true),
  ('Chưa thanh toán', '#fca5a5', '#7f1d1d', 2, true)
ON CONFLICT (label) DO NOTHING;

-- 7. Seed cấu hình cột (10 cột chuẩn như hình + cột Ghi chú/Mã hồ sơ sẵn sàng bật)
INSERT INTO public.case_column_configs (column_key, label, field_type, is_system, is_visible, sort_order, options) VALUES
  ('service_type_label', 'Loại', 'type_select', true, true, 1, '[]'::jsonb),
  ('company_name_display', 'Công ty', 'text', true, true, 2, '[]'::jsonb),
  ('filing_status', 'Trạng thái', 'filing_select', true, true, 3, '[]'::jsonb),
  ('received_date', 'Ngày', 'date', true, true, 4, '[]'::jsonb),
  ('quoted_price', 'Giá KH', 'currency', true, true, 5, '[]'::jsonb),
  ('intermediary_price', 'Giá TG', 'currency', true, true, 6, '[]'::jsonb),
  ('cost_amount', 'CP', 'currency', true, true, 7, '[]'::jsonb),
  ('profit_amount', 'LN', 'currency', true, true, 8, '[]'::jsonb),
  ('info_sender', 'Người gửi', 'text', true, true, 9, '[]'::jsonb),
  ('payment_status', 'TTTT', 'payment_select', true, true, 10, '[]'::jsonb),
  ('notes', 'Ghi chú', 'textarea', true, false, 11, '[]'::jsonb),
  ('case_code', 'Mã hồ sơ', 'text', true, false, 12, '[]'::jsonb),
  ('due_date', 'Hạn xử lý', 'date', true, false, 13, '[]'::jsonb)
ON CONFLICT (column_key) DO NOTHING;

-- 8. Backfill thông tin hiển thị cho 3 hồ sơ mẫu hiện có
UPDATE public.service_cases sc
SET
  service_type_label = COALESCE(sc.service_type_label, s.name),
  company_name_display = COALESCE(sc.company_name_display, c.company_name),
  filing_status = COALESCE(
    sc.filing_status,
    CASE sc.kanban_status
      WHEN 'completed' THEN 'Hoàn tất'
      WHEN 'waiting_authority' THEN 'Đã nộp'
      WHEN 'waiting_customer' THEN 'Gửi KH ký'
      ELSE 'Mới nhận'
    END
  ),
  quoted_price = COALESCE(NULLIF(sc.quoted_price, 0), cf.contract_value, 0),
  profit_amount = COALESCE(NULLIF(sc.profit_amount, 0), cf.contract_value - cf.incurred_cost, 0),
  payment_status = CASE WHEN cf.remaining_debt <= 0 AND cf.contract_value > 0 THEN 'Đã thanh toán' ELSE 'Chưa thanh toán' END
FROM public.customers c, public.services s, public.case_financials cf
WHERE sc.customer_id = c.id AND sc.service_id = s.id AND cf.case_id = sc.id;
