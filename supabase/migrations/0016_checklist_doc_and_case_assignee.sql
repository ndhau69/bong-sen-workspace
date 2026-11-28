-- Allow shared internal documents (customer_id NULL) and add Người làm (assigned_staff_id) column config
ALTER TABLE public.documents
  ALTER COLUMN customer_id DROP NOT NULL;

INSERT INTO public.case_column_configs (column_key, label, field_type, is_system, is_visible, sort_order, options)
VALUES ('assigned_staff_id', 'Người làm', 'select', true, true, 14, '[]'::jsonb)
ON CONFLICT (column_key) DO UPDATE
SET label = 'Người làm', is_visible = true, sort_order = 14;
