-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0013: REMOVE REDUNDANT EMPLOYEES SCREEN
-- Mọi thông tin nhân sự lấy tập trung từ User (public.profiles) & UserAccessPage
-- ============================================================================

DELETE FROM public.user_screen_permissions WHERE screen_key = 'employees';
DELETE FROM public.role_screen_permissions WHERE screen_key = 'employees';
