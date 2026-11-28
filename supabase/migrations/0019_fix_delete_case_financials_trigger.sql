-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0019: FIX CASE DELETE TRIGGER ON CASE_FINANCIALS
-- ============================================================================
-- Khi xóa service_cases, ON DELETE CASCADE xóa case_payments và case_expenses,
-- kích hoạt recalculate_case_financials() AFTER DELETE. Cần kiểm tra xem
-- service_cases cha còn tồn tại không trước khi upsert lại case_financials.

CREATE OR REPLACE FUNCTION public.recalculate_case_financials()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_case_id uuid;
  v_paid numeric(15,2);
  v_cost numeric(15,2);
BEGIN
  v_case_id := COALESCE(NEW.case_id, OLD.case_id);

  IF NOT EXISTS (SELECT 1 FROM public.service_cases WHERE id = v_case_id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM public.case_payments WHERE case_id = v_case_id;
  SELECT COALESCE(SUM(amount), 0) INTO v_cost FROM public.case_expenses WHERE case_id = v_case_id;

  INSERT INTO public.case_financials (case_id, paid_amount, incurred_cost)
  VALUES (v_case_id, v_paid, v_cost)
  ON CONFLICT (case_id) DO UPDATE
  SET paid_amount = EXCLUDED.paid_amount,
      incurred_cost = EXCLUDED.incurred_cost,
      updated_at = now();

  RETURN COALESCE(NEW, OLD);
END;
$$;
