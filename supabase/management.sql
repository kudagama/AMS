BEGIN;
DROP POLICY IF EXISTS admin_shift_insert ON public.shifts;
CREATE POLICY admin_shift_insert ON public.shifts FOR INSERT TO authenticated WITH CHECK (public.is_ams_admin());
DROP POLICY IF EXISTS admin_profile_update ON public.profiles;
CREATE POLICY admin_profile_update ON public.profiles FOR UPDATE TO authenticated USING (public.is_ams_admin()) WITH CHECK (public.is_ams_admin());
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (agent_id, name, department_id, shift_group_id) ON public.profiles TO authenticated;
GRANT INSERT ON public.shifts TO authenticated;
COMMIT;
