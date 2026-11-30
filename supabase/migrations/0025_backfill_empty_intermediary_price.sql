-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0025: CẬP NHẬT GIÁ TG TRỐNG BẰNG GIÁ LỢI NHUẬN
-- ============================================================================

UPDATE public.service_cases
SET intermediary_price = profit_amount
WHERE COALESCE(intermediary_price, 0) = 0
  AND COALESCE(profit_amount, 0) <> 0;
