BEGIN;
CREATE OR REPLACE FUNCTION public.attendance_reconciliation(p_from date,p_to date)
RETURNS TABLE(shift_id uuid,user_id uuid,shift_date date,scheduled_start timestamptz,scheduled_end timestamptz,check_in timestamptz,check_out timestamptz,reconciled_status text,elapsed_minutes numeric,late_minutes numeric,early_minutes numeric,extra_minutes numeric,approved_excuse_minutes numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.is_ams_active() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>92 THEN RAISE EXCEPTION 'Select up to 93 days'; END IF;
 RETURN QUERY
 WITH roster AS (
 SELECT s.id,s.user_id,s.shift_date,s.type,s.status,
 (s.shift_date+s.start_time) AT TIME ZONE 'Asia/Colombo' AS st,
 (s.shift_date+s.end_time+CASE WHEN s.end_time<s.start_time THEN interval '1 day' ELSE interval '0' END) AT TIME ZONE 'Asia/Colombo' AS en
 FROM public.shifts s WHERE s.shift_date BETWEEN p_from AND p_to AND s.status IS DISTINCT FROM 'CANCELLED'
 AND (s.user_id=auth.uid() OR public.is_ams_admin() OR public.is_ams_supervisor(s.user_id))
 )
 SELECT r.id,r.user_id,r.shift_date,r.st,r.en,a.check_in,a.check_out,
 CASE WHEN r.type='OFF_DAY' THEN 'OFF_DAY' WHEN a.status='LEAVE' THEN 'LEAVE' WHEN a.check_in IS NOT NULL AND a.check_out IS NULL THEN 'OPEN' WHEN a.check_in IS NOT NULL THEN CASE WHEN a.check_in>r.st THEN 'LATE' ELSE 'PRESENT' END WHEN now()<r.en THEN 'PENDING' WHEN coalesce(e.minutes,0)>=extract(epoch FROM (r.en-r.st))/60 AND r.en>r.st THEN 'EXCUSED' ELSE 'ABSENT_REVIEW' END,
 CASE WHEN a.check_out IS NOT NULL AND a.check_in IS NOT NULL THEN greatest(0,extract(epoch FROM (a.check_out-a.check_in))/60) ELSE 0 END,
 CASE WHEN a.check_in IS NOT NULL THEN greatest(0,extract(epoch FROM (a.check_in-r.st))/60) ELSE 0 END,
 CASE WHEN a.check_out IS NOT NULL THEN greatest(0,extract(epoch FROM (r.en-a.check_out))/60) ELSE 0 END,
 CASE WHEN a.check_out IS NOT NULL AND a.check_in IS NOT NULL THEN greatest(0,extract(epoch FROM (a.check_out-greatest(r.en,a.check_in)))/60) ELSE 0 END,
 coalesce(e.minutes,0)
 FROM roster r LEFT JOIN public.attendance a ON a.shift_id=r.id AND a.user_id=r.user_id
 LEFT JOIN LATERAL (
 SELECT sum(extract(epoch FROM (upper(x)-lower(x)))/60) AS minutes
 FROM unnest((SELECT range_agg(tstzrange(greatest(l.from_time,r.st),least(l.to_time,r.en),'[)')) FROM public.excuse_logs l WHERE l.user_id=r.user_id AND l.status='APPROVED' AND l.from_time<r.en AND l.to_time>r.st AND r.en>r.st AND r.type IS DISTINCT FROM 'OFF_DAY')) AS ranges(x)
 ) e ON true;
END; $$;
REVOKE ALL ON FUNCTION public.attendance_reconciliation(date,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attendance_reconciliation(date,date) TO authenticated;
COMMIT;
