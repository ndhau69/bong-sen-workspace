-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0027: TỰ ĐỘNG SẮP XẾP CÔNG NỢ DVKT THEO
-- PHẢI THU LỚN -> NHỎ & CẬP NHẬT LẠI SỐ THỨ TỰ (sheet_no, row_order)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.resequence_dvkt_enterprises_by_receivable(p_debt_year integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  WITH ranked AS (
    SELECT
      e.id,
      ROW_NUMBER() OVER (
        ORDER BY
          COALESCE(SUM(
            CASE
              WHEN p.period_key LIKE '%_con'
                THEN COALESCE(d.receivable_amount, 0) - COALESCE(d.paid_amount, 0)
              ELSE COALESCE(d.receivable_amount, 0)
            END
          ), 0) DESC,
          e.row_order ASC,
          e.created_at ASC,
          e.id ASC
      ) AS new_pos
    FROM public.dvkt_debt_enterprises e
    LEFT JOIN public.dvkt_debt_periods p
      ON p.debt_year = e.debt_year
     AND p.is_active = true
    LEFT JOIN public.dvkt_enterprise_debts d
      ON d.enterprise_id = e.id
     AND d.period_key = p.period_key
    WHERE e.debt_year = p_debt_year
    GROUP BY e.id, e.row_order, e.created_at
  )
  UPDATE public.dvkt_debt_enterprises e
  SET
    sheet_no = r.new_pos::text,
    row_order = r.new_pos
  FROM ranked r
  WHERE e.id = r.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resequence_dvkt_enterprises_by_receivable(integer) TO authenticated;

-- Sắp xếp và đánh lại STT ngay cho dữ liệu năm 2026 hiện có
SELECT public.resequence_dvkt_enterprises_by_receivable(2026);
