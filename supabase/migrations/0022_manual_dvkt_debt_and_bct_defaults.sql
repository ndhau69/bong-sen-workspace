-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0022:
--   1. MẶC ĐỊNH 'Chưa nộp' CHO CÁC CỘT Q3, Q4, BCTC Ở BẢNG BCT
--   2. BẢNG CÔNG NỢ DVKT ĐỘC LẬP (ĐIỀN THỦ CÔNG, KHÔNG LẤY TỪ KHÁCH HÀNG)
--   3. IMPORT DỮ LIỆU CÔNG NỢ 2026 TỪ FILE NHI_CÔNG NỢ KH (45 DOANH NGHIỆP)
-- ============================================================================

-- 1. Backfill giá trị mặc định 'Chưa nộp' cho KH đang hoạt động chưa có giá trị ở Q3/Q4/BCTC
INSERT INTO public.customer_tax_tracking (customer_id, values)
SELECT
  c.id,
  jsonb_build_object(
    'bct_q3_26', 'Chưa nộp',
    'bct_q4_26', 'Chưa nộp',
    'bctc_2026', 'Chưa nộp'
  )
FROM public.customers c
WHERE c.deleted_at IS NULL
  AND c.operating_status = 'Đang hoạt động'
ON CONFLICT (customer_id) DO UPDATE
SET values = jsonb_strip_nulls(
  jsonb_build_object(
    'bct_q3_26', 'Chưa nộp',
    'bct_q4_26', 'Chưa nộp',
    'bctc_2026', 'Chưa nộp'
  ) || COALESCE(public.customer_tax_tracking.values, '{}'::jsonb)
);

-- 2. Bảng doanh nghiệp công nợ DVKT độc lập (theo từng năm)
CREATE TABLE IF NOT EXISTS public.dvkt_debt_enterprises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  debt_year int NOT NULL DEFAULT 2026,
  sheet_no text,
  company_name text NOT NULL DEFAULT '',
  row_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dvkt_debt_enterprises_year_order
  ON public.dvkt_debt_enterprises (debt_year, row_order);

CREATE TABLE IF NOT EXISTS public.dvkt_enterprise_debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enterprise_id uuid NOT NULL REFERENCES public.dvkt_debt_enterprises(id) ON DELETE CASCADE,
  period_key text NOT NULL REFERENCES public.dvkt_debt_periods(period_key) ON UPDATE CASCADE ON DELETE CASCADE,
  receivable_amount numeric(15,0) NOT NULL DEFAULT 0,
  paid_amount numeric(15,0) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enterprise_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_dvkt_ent_debts_enterprise ON public.dvkt_enterprise_debts (enterprise_id);
CREATE INDEX IF NOT EXISTS idx_dvkt_ent_debts_period ON public.dvkt_enterprise_debts (period_key);

DROP TRIGGER IF EXISTS trg_dvkt_debt_enterprises_updated_at ON public.dvkt_debt_enterprises;
CREATE TRIGGER trg_dvkt_debt_enterprises_updated_at
  BEFORE UPDATE ON public.dvkt_debt_enterprises
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_dvkt_enterprise_debts_updated_at ON public.dvkt_enterprise_debts;
CREATE TRIGGER trg_dvkt_enterprise_debts_updated_at
  BEFORE UPDATE ON public.dvkt_enterprise_debts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.dvkt_debt_enterprises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dvkt_enterprise_debts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Finance roles manage dvkt debt enterprises" ON public.dvkt_debt_enterprises;
CREATE POLICY "Finance roles manage dvkt debt enterprises"
  ON public.dvkt_debt_enterprises FOR ALL TO authenticated
  USING (public.can_view_finance())
  WITH CHECK (public.can_view_finance());

DROP POLICY IF EXISTS "Finance roles manage dvkt enterprise debts" ON public.dvkt_enterprise_debts;
CREATE POLICY "Finance roles manage dvkt enterprise debts"
  ON public.dvkt_enterprise_debts FOR ALL TO authenticated
  USING (public.can_view_finance())
  WITH CHECK (public.can_view_finance());

-- 3. Seed dữ liệu Công nợ 2026 từ Google Sheet Nhi_Công nợ KH (chỉ chạy nếu chưa có dữ liệu năm 2026)
DO $$
DECLARE
  v_ent_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.dvkt_debt_enterprises WHERE debt_year = 2026) THEN
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '1', 'CTY HẰNG+NHI', 1)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 26750000, 26750000), (v_ent_id, 'q2_26', 44050000, 18250000), (v_ent_id, 'q3_26', 46800000, 5250000);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '2', 'BÔNG SEN', 2)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 13500000, 5500000), (v_ent_id, 'q2_26', 13500000, 3000000), (v_ent_id, 'q3_26', 13500000, 0), (v_ent_id, 'q4_26', 13500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '3', 'ĐẮC XUÂN', 3)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q4_26', 7500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '4', 'FHOME', 4)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 3000000, 3000000), (v_ent_id, 'q2_26', 3000000, 3000000), (v_ent_id, 'q3_26', 3000000, 3000000), (v_ent_id, 'q4_26', 3000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '5', 'TP MEDIA', 5)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 1000000, 1000000), (v_ent_id, 'q2_26', 1000000, 1000000), (v_ent_id, 'q3_26', 1000000, 1000000), (v_ent_id, 'q4_26', 1000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '6', 'ĐỖ GIA', 6)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 5100000, 5100000), (v_ent_id, 'q2_26', 5100000, 5100000), (v_ent_id, 'q3_26', 5100000, 5100000), (v_ent_id, 'q4_26', 5100000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '7', 'BRV', 7)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q2_26', -1260000, 0), (v_ent_id, 'q3_26', 2000000, 0), (v_ent_id, 'q4_26', 2000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '8', 'BÌNH THIÊN', 8)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 500000, 0), (v_ent_id, 'q2_26', 500000, 0), (v_ent_id, 'q3_26', 500000, 0), (v_ent_id, 'q4_26', 500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '9', 'NAM NGÂN', 9)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 3000000, 3000000), (v_ent_id, 'q2_26', 3000000, 3000000), (v_ent_id, 'q3_26', 3000000, 0), (v_ent_id, 'q4_26', 3000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '10', 'SUNPART', 10)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 4500000, 4500000), (v_ent_id, 'q2_26', 3000000, 3000000), (v_ent_id, 'q3_26', 4500000, 3000000), (v_ent_id, 'q4_26', 4500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '11', 'MAI UYÊN', 11)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 500000, 0), (v_ent_id, 'q2_26', 500000, 0), (v_ent_id, 'q3_26', 500000, 0), (v_ent_id, 'q4_26', 500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '12', 'NGUYÊN THIÊN', 12)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 4500000, 4500000), (v_ent_id, 'q2_26', 4500000, 4500000), (v_ent_id, 'q3_26', 4500000, 4500000), (v_ent_id, 'q4_26', 4500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '13', 'NEWDANA', 13)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 1000000, 1000000), (v_ent_id, 'q2_26', 1000000, 1000000), (v_ent_id, 'q3_26', 1000000, 1000000), (v_ent_id, 'q4_26', 1000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '14', 'NHẬT TRÂM', 14)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 2000000, 2000000), (v_ent_id, 'q2_26', 4500000, 4500000), (v_ent_id, 'q3_26', 4500000, 4500000), (v_ent_id, 'q4_26', 4500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '15', 'TRẦN TÀI THẮNG', 15)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 3000000, 3000000), (v_ent_id, 'q2_26', 3000000, 3000000), (v_ent_id, 'q3_26', 3000000, 3000000), (v_ent_id, 'q4_26', 3000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '16', 'TRẦM HƯƠNG Á CHÂU', 16)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 2000000, 0), (v_ent_id, 'q2_26', 2000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, NULL, 'Bút Tháp Trầm Hương', 17)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 2000000, 0), (v_ent_id, 'q2_26', 2000000, 0), (v_ent_id, 'q3_26', 2000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '17', 'VẠN THẢO', 18)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '18', 'VINTECH', 19)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '19', 'TRUNG GIA CƯỜNG', 20)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 500000, 0), (v_ent_id, 'q2_26', 500000, 0), (v_ent_id, 'q3_26', 500000, 0), (v_ent_id, 'q4_26', 500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '20', 'Hải Đăng An Phát', 21)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 1500000, 0), (v_ent_id, 'q2_26', 1500000, 0), (v_ent_id, 'q3_26', 1500000, 0), (v_ent_id, 'q4_26', 1500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '21', 'TRUNG QUANG PHÚC', 22)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 2000000, 2000000), (v_ent_id, 'q2_26', 2000000, 2000000), (v_ent_id, 'q3_26', 2000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '22', 'HUYỀN HOÀ HUY', 23)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '23', 'VŨ ĐĂNG KHOA', 24)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 4500000, 4500000), (v_ent_id, 'q2_26', 4500000, 4500000), (v_ent_id, 'q3_26', 4500000, 0), (v_ent_id, 'q4_26', 4500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '24', 'ĐÌNH MINH', 25)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 4500000, 4500000), (v_ent_id, 'q2_26', 4500000, 4500000), (v_ent_id, 'q3_26', 5000000, 5000000), (v_ent_id, 'q4_26', 5000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '25', 'ANH QUANG HUY', 26)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 19500000, 19500000), (v_ent_id, 'q2_26', 19500000, 18000000), (v_ent_id, 'q3_26', 18000000, 18000000), (v_ent_id, 'q4_26', 18000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '26', 'HUY ĐÌNH ANH', 27)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 6500000, 6500000), (v_ent_id, 'q2_26', 6500000, 6500000), (v_ent_id, 'q3_26', 6500000, 6500000), (v_ent_id, 'q4_26', 7000000, 7000000);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '27', 'BẰNG TẤN PHÁT', 28)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 2000000, 2000000), (v_ent_id, 'q2_26', 2000000, 2000000), (v_ent_id, 'q3_26', 2000000, 2000000), (v_ent_id, 'q4_26', 2000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '28', 'HẢI QUÂN ANH', 29)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 4500000, 4500000), (v_ent_id, 'q2_26', 4500000, 4500000), (v_ent_id, 'q3_26', 6000000, 6000000), (v_ent_id, 'q4_26', 6000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '29', 'ANH NHI BAKERY', 30)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '30', 'NHẬT HÙNG', 31)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 500000, 500000), (v_ent_id, 'q2_26', 1500000, 1500000), (v_ent_id, 'q3_26', 1500000, 1500000), (v_ent_id, 'q4_26', 1500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '31', 'SMART CA', 32)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '32', 'ĐÔNG HÒA SA', 33)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 500000, 500000), (v_ent_id, 'q2_26', 500000, 500000), (v_ent_id, 'q3_26', 500000, 500000), (v_ent_id, 'q4_26', 500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '33', 'KIM THIÊN THANH', 34)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '34', 'VSANG', 35)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '35', 'BẢO QUYÊN', 36)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 4500000, 4500000), (v_ent_id, 'q2_26', 4500000, 4500000), (v_ent_id, 'q3_26', 4500000, 0), (v_ent_id, 'q4_26', 4500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '36', 'SIKA LIÊN CHIỂU', 37)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '37', 'NASA', 38)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '38', 'MINH NHẬT', 39)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 1500000, 0), (v_ent_id, 'q2_26', 3000000, 0), (v_ent_id, 'q3_26', 3000000, 0), (v_ent_id, 'q4_26', 3000000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '39', 'TRỌNG TÍN NGHĨA', 40)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_enterprise_debts (enterprise_id, period_key, receivable_amount, paid_amount)
    VALUES (v_ent_id, 'q1_26', 500000, 0), (v_ent_id, 'q2_26', 500000, 0), (v_ent_id, 'q3_26', 500000, 0), (v_ent_id, 'q4_26', 500000, 0);
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '40', 'NONO', 41)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '41', 'Tân Home', 42)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '42', 'sunland', 43)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '48', 'NEWLIFE', 44)
    RETURNING id INTO v_ent_id;
    INSERT INTO public.dvkt_debt_enterprises (debt_year, sheet_no, company_name, row_order)
    VALUES (2026, '49', 'HẢI HOÀNG', 45)
    RETURNING id INTO v_ent_id;
  END IF;
END
$$;
