-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0026: FIX LỖI RLS XÓA MỀM KHÁCH HÀNG
-- & CHỈ CHO PHÉP 2 USER (hau.nguyen, nhi.pham) XÓA KHÁCH HÀNG (CRM)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_allowed_customer_deleter()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (
        lower(trim(p.email)) IN ('hau.nguyen@ketoanbongsen.vn', 'nhi.pham@ketoanbongsen.vn')
        OR split_part(lower(trim(p.email)), '@', 1) IN ('hau.nguyen', 'nhi.pham')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.soft_delete_customer(p_customer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_allowed_customer_deleter() THEN
    RAISE EXCEPTION 'Chỉ hau.nguyen và nhi.pham mới có quyền xóa khách hàng'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.customers
  SET deleted_at = now()
  WHERE id = p_customer_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy khách hàng hoặc khách hàng đã bị xóa trước đó'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.soft_delete_customer(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_customer_delete_allowlist()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_allowed_customer_deleter() THEN
      RAISE EXCEPTION 'Chỉ hau.nguyen và nhi.pham mới có quyền xóa khách hàng'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_enforce_customer_delete_allowlist
  BEFORE UPDATE OR DELETE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_customer_delete_allowlist();
