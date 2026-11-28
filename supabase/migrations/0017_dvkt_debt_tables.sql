-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0017: CÔNG NỢ DVKT THEO KỲ (2025 CÒN, Q1-Q4/26)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.dvkt_debt_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_key text NOT NULL UNIQUE,
  label text NOT NULL,
  debt_year int NOT NULL DEFAULT 2026,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.dvkt_customer_debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  period_key text NOT NULL REFERENCES public.dvkt_debt_periods(period_key) ON UPDATE CASCADE ON DELETE CASCADE,
  receivable_amount numeric(15,0) NOT NULL DEFAULT 0,
  paid_amount numeric(15,0) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_dvkt_debts_customer ON public.dvkt_customer_debts (customer_id);
CREATE INDEX IF NOT EXISTS idx_dvkt_debts_period ON public.dvkt_customer_debts (period_key);

CREATE TRIGGER trg_dvkt_debt_periods_updated_at
  BEFORE UPDATE ON public.dvkt_debt_periods
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_dvkt_customer_debts_updated_at
  BEFORE UPDATE ON public.dvkt_customer_debts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.dvkt_debt_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dvkt_customer_debts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Finance roles manage dvkt debt periods"
  ON public.dvkt_debt_periods FOR ALL TO authenticated
  USING (public.can_view_finance())
  WITH CHECK (public.can_view_finance());

CREATE POLICY "Finance roles manage dvkt customer debts"
  ON public.dvkt_customer_debts FOR ALL TO authenticated
  USING (public.can_view_finance())
  WITH CHECK (public.can_view_finance());

INSERT INTO public.dvkt_debt_periods (period_key, label, sort_order, is_active, debt_year) VALUES
  ('2025_con', '2025 CÒN', 1, true, 2026),
  ('q1_26', 'Q1/26', 2, true, 2026),
  ('q2_26', 'Q2/26', 3, true, 2026),
  ('q3_26', 'Q3/26', 4, true, 2026),
  ('q4_26', 'Q4/26', 5, true, 2026),
  ('2026_con', '2026 CÒN', 1, true, 2027),
  ('q1_27', 'Q1/27', 2, true, 2027),
  ('q2_27', 'Q2/27', 3, true, 2027),
  ('q3_27', 'Q3/27', 4, true, 2027),
  ('q4_27', 'Q4/27', 5, true, 2027)
ON CONFLICT (period_key) DO NOTHING;
