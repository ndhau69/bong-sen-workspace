-- ============================================================================
-- BÔNG SEN ACCOUNTING - MIGRATION 0023: BỘ THƯ MỤC HYPERLINK GOOGLE DRIVE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.drive_folder_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.drive_folder_links(id) ON DELETE CASCADE,
  name text NOT NULL,
  drive_url text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_drive_folder_links_parent ON public.drive_folder_links (parent_id, sort_order);

CREATE TRIGGER trg_drive_folder_links_updated_at
  BEFORE UPDATE ON public.drive_folder_links
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.drive_folder_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users read drive folder links"
  ON public.drive_folder_links FOR SELECT TO authenticated USING (true);

CREATE POLICY "Staff manage drive folder links"
  ON public.drive_folder_links FOR ALL TO authenticated
  USING (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'))
  WITH CHECK (public.current_user_role() IN ('admin', 'manager', 'staff', 'accountant'));

DO $$
DECLARE
  v_root_id uuid;
  v_tldn_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.drive_folder_links) THEN
    INSERT INTO public.drive_folder_links (parent_id, name, drive_url, sort_order)
    VALUES (
      NULL,
      '3. BONG SEN_HỒ SƠ DỊCH VỤ',
      'https://drive.google.com/drive/folders/1PR3AlZGlaUJq1dQWYDZ3oYtkhY0nX_tF',
      1
    )
    RETURNING id INTO v_root_id;

    INSERT INTO public.drive_folder_links (parent_id, name, drive_url, sort_order)
    VALUES (
      v_root_id,
      'Thành lập công ty',
      'https://drive.google.com/drive/folders/1yjaIf6eaNntY-9EwSMQP9eKYJL0nt5Su',
      1
    )
    RETURNING id INTO v_tldn_id;

    INSERT INTO public.drive_folder_links (parent_id, name, drive_url, sort_order)
    VALUES (
      v_root_id,
      'Thay đổi ĐKKD',
      'https://drive.google.com/drive/folders/1N7Qx8OYIGMzNSzoqG1VTxwj180q4zfI2',
      2
    );

    INSERT INTO public.drive_folder_links (parent_id, name, drive_url, sort_order)
    VALUES (
      v_root_id,
      'Giải thể',
      'https://drive.google.com/drive/folders/1HgoqrzUQBXOQ5lPCyeoyAtK-N1_Xfz_K',
      3
    );

    INSERT INTO public.drive_folder_links (parent_id, name, drive_url, sort_order)
    VALUES
      (
        v_tldn_id,
        'TNHH 1TV_CÔNG TY TNHH DỊCH VỤ DU LỊCH ĐÔNG ASIA',
        'https://drive.google.com/drive/folders/1Vv-lQwlOHohDsLfGzvaua7DPCtXFPpTB',
        1
      ),
      (
        v_tldn_id,
        'TNHH 1TV_CÔNG TY TNHH MTV ADUTEX VINA',
        'https://drive.google.com/drive/folders/100p94kljNIWAGVYvWSFqY-LvRF50N6-u',
        2
      );
  END IF;
END
$$;
