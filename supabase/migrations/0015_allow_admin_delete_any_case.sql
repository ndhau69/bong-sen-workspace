-- Allow Admin to delete any service_cases row regardless of status (RLS already restricts DELETE to admin only)
DROP TRIGGER IF EXISTS trg_prevent_delete_completed_case ON public.service_cases;
DROP FUNCTION IF EXISTS public.prevent_delete_completed_case();
