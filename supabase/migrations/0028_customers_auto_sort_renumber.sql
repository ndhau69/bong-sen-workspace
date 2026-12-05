-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0028: TỰ ĐỘNG SẮP XẾP & ĐÁNH LẠI STT (sheet_no)
-- KHÁCH HÀNG THEO QUY TẮC ƯU TIÊN:
--   1. Đang hoạt động & PIC = Nhi
--   2. Đang hoạt động & các PIC khác (gom nhóm theo PIC, chưa gán PIC ở cuối nhóm đang HĐ)
--   3. Tất cả công ty Ngưng hoạt động / không ở trạng thái Đang hoạt động (đưa xuống dưới)
-- Tự động chạy khi INSERT / UPDATE (pic_name, operating_status, deleted_at) / DELETE.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.resequence_customers_by_priority()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  WITH ranked AS (
    SELECT
      c.id,
      ROW_NUMBER() OVER (
        ORDER BY
          CASE
            WHEN lower(trim(COALESCE(c.operating_status, ''))) = 'đang hoạt động' THEN 0
            ELSE 1
          END ASC,
          CASE
            WHEN lower(trim(COALESCE(c.pic_name, ''))) = 'nhi' THEN 0
            WHEN NULLIF(trim(COALESCE(c.pic_name, '')), '') IS NOT NULL THEN 1
            ELSE 2
          END ASC,
          lower(trim(COALESCE(c.pic_name, ''))) ASC,
          CASE
            WHEN trim(COALESCE(c.sheet_no, '')) ~ '^\d+$' THEN trim(c.sheet_no)::integer
            ELSE 999999
          END ASC,
          c.created_at ASC,
          c.id ASC
      ) AS new_pos
    FROM public.customers c
    WHERE c.deleted_at IS NULL
  )
  UPDATE public.customers c
  SET sheet_no = r.new_pos::text
  FROM ranked r
  WHERE c.id = r.id
    AND c.sheet_no IS DISTINCT FROM r.new_pos::text;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resequence_customers_by_priority() TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_resequence_customers_by_priority()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN NULL;
  END IF;
  PERFORM public.resequence_customers_by_priority();
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_customers_auto_resequence ON public.customers;
CREATE TRIGGER trg_customers_auto_resequence
AFTER INSERT OR DELETE OR UPDATE OF pic_name, operating_status, deleted_at
ON public.customers
FOR EACH STATEMENT
EXECUTE FUNCTION public.trg_resequence_customers_by_priority();

-- Sắp xếp và đánh lại STT ngay cho toàn bộ danh sách khách hàng hiện có
SELECT public.resequence_customers_by_priority();
