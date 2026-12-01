-- Preserve public access to active brands and allow administrators to manage all brands,
-- without overlapping SELECT policies for authenticated administrators.
DROP POLICY IF EXISTS "Admins manage all brands" ON public.brands;
DROP POLICY IF EXISTS "Active brands are public" ON public.brands;

CREATE POLICY "Active brands and admins can read"
ON public.brands FOR SELECT TO anon, authenticated
USING (is_active = true OR (SELECT public.is_admin()));

CREATE POLICY "Admins insert brands"
ON public.brands FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins update brands"
ON public.brands FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "Admins delete brands"
ON public.brands FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));
