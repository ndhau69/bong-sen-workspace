-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0018: ALLOW RECORD DELETION ACROSS ALL MENUS
-- & UPDATE 2026 CASE PROFIT FORMULA (LN = Giá TG - CP; if Giá TG = 0 -> Giá KH - CP)
-- ============================================================================

-- 1. Cho phép xóa cả hồ sơ đã hoàn thành (thay body trigger function sang no-op)
CREATE OR REPLACE FUNCTION public.prevent_delete_completed_case()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN OLD;
END;
$$;

-- 2. Mở thêm permissive RLS policies cho tất cả role đang hoạt động để xóa bản ghi trên mọi menu
-- 2a. Khách hàng (xóa mềm qua UPDATE deleted_at hoặc DELETE trực tiếp)
CREATE POLICY "All active roles soft delete or update customers"
  ON public.customers FOR UPDATE TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "All active roles delete customers"
  ON public.customers FOR DELETE TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

-- 2b. Hồ sơ dịch vụ & bình luận / thu / chi liên quan
CREATE POLICY "All active roles delete service cases"
  ON public.service_cases FOR DELETE TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "All active roles delete case comments"
  ON public.case_comments FOR DELETE TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Finance and managers manage case_payments"
  ON public.case_payments FOR ALL TO authenticated
  USING (public.can_view_finance())
  WITH CHECK (public.can_view_finance());

CREATE POLICY "Finance and managers manage case_expenses"
  ON public.case_expenses FOR ALL TO authenticated
  USING (public.can_view_finance())
  WITH CHECK (public.can_view_finance());

-- 2c. Tài liệu, Thư mục & Storage
CREATE POLICY "All active roles delete documents"
  ON public.documents FOR DELETE TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "All active roles manage document folders"
  ON public.document_folders FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "All active roles delete storage case documents"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'case-documents'
    AND public.current_user_role() IS NOT NULL
  );

-- 2d. Cấu hình hệ thống (Dịch vụ, Nhóm dịch vụ, Quy trình, Phòng ban, Audit Log, Sync Log)
CREATE POLICY "Settings users manage departments v2"
  ON public.departments FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Settings users manage service categories v2"
  ON public.service_categories FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Settings users manage services v2"
  ON public.services FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Settings users manage workflow templates v2"
  ON public.workflow_templates FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Settings users manage workflow template steps v2"
  ON public.workflow_template_steps FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

CREATE POLICY "Managers delete audit logs"
  ON public.audit_logs FOR DELETE TO authenticated
  USING (public.is_admin_or_manager());

CREATE POLICY "Finance delete integration sync logs"
  ON public.integration_sync_logs FOR DELETE TO authenticated
  USING (public.can_view_finance());

-- 3. Cập nhật lại cột LN (profit_amount) cho các hồ sơ năm 2026:
--    LN = Giá TG - CP (nếu Giá TG = 0 thì lấy Giá KH - CP)
UPDATE public.service_cases
SET profit_amount = CASE
  WHEN COALESCE(intermediary_price, 0) > 0 THEN COALESCE(intermediary_price, 0) - COALESCE(cost_amount, 0)
  ELSE COALESCE(quoted_price, 0) - COALESCE(cost_amount, 0)
END
WHERE received_date >= '2026-01-01' OR case_code LIKE 'HS-2026-%';
