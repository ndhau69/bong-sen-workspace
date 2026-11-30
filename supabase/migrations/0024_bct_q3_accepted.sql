-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0024: CẬP NHẬT Q3/26 THÀNH 'Chấp nhận'
-- ============================================================================

INSERT INTO public.customer_tax_tracking (customer_id, values)
SELECT
  c.id,
  jsonb_build_object('bct_q3_26', 'Chấp nhận')
FROM public.customers c
WHERE c.deleted_at IS NULL
  AND c.operating_status = 'Đang hoạt động'
ON CONFLICT (customer_id) DO UPDATE
SET values = COALESCE(public.customer_tax_tracking.values, '{}'::jsonb) || jsonb_build_object('bct_q3_26', 'Chấp nhận');
