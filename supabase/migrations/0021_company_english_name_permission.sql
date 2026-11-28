-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0021: QUYỀN MÀN HÌNH TÊN TIẾNG ANH CÔNG TY
-- ============================================================================

INSERT INTO public.role_screen_permissions (role, screen_key, is_visible) VALUES
  ('admin', 'company_english_name', true),
  ('manager', 'company_english_name', true),
  ('staff', 'company_english_name', true),
  ('accountant', 'company_english_name', true)
ON CONFLICT (role, screen_key) DO NOTHING;
