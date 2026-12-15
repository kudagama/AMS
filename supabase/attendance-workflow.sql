BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_shift_unique ON public.attendance(shift_id) WHERE shift_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_one_open_per_agent ON public.attendance(user_id) WHERE check_in IS NOT NULL AND check_out IS NULL;
CREATE OR REPLACE FUNCTION public.attendance_check_in(p_shift uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.shifts%ROWTYPE; v_now timestamptz:=clock_timestamp(); v_start timestamptz; v_end timestamptz; v_id uuid;
BEGIN
 IF NOT public.is_ams_active() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.shifts WHERE id=p_shift FOR UPDATE;
 IF s.id IS NULL OR s.user_id<>auth.uid() OR s.status NOT IN ('SCHEDULED','SWAP_PENDING') OR s.type IS NULL OR s.type='OFF_DAY' OR s.start_time=s.end_time THEN RAISE EXCEPTION 'Invalid shift'; END IF;
 v_start:=(s.shift_date+s.start_time) AT TIME ZONE 'Asia/Colombo';
 v_end:=(s.shift_date+s.end_time+CASE WHEN s.end_time<s.start_time THEN interval '1 day' ELSE interval '0' END) AT TIME ZONE 'Asia/Colombo';
 IF v_now<v_start-interval '30 minutes' OR v_now>=v_end THEN RAISE EXCEPTION 'Outside check-in window'; END IF;
 IF s.status='SWAP_PENDING' THEN RAISE EXCEPTION 'Resolve pending swap before check-in'; END IF;
 INSERT INTO public.attendance(user_id,shift_id,attendance_date,check_in,status) VALUES(auth.uid(),s.id,s.shift_date,v_now,CASE WHEN v_now>v_start THEN 'LATE' ELSE 'PRESENT' END) RETURNING id INTO v_id;
 UPDATE public.shifts SET status='IN_PROGRESS',allow_swap=false WHERE id=s.id;
 UPDATE public.profiles SET current_shift_status='ON_SHIFT' WHERE id=auth.uid();
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),'ATTENDANCE_CHECK_IN','Attendance',v_id::text);
 RETURN v_id;
END; $$;
CREATE OR REPLACE FUNCTION public.attendance_check_out(p_attendance uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attendance%ROWTYPE; s public.shifts%ROWTYPE; v_now timestamptz:=clock_timestamp(); v_end timestamptz;
BEGIN
 IF NOT public.is_ams_active() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO a FROM public.attendance WHERE id=p_attendance AND user_id=auth.uid() FOR UPDATE;
 IF a.id IS NULL OR a.check_in IS NULL OR a.check_out IS NOT NULL THEN RAISE EXCEPTION 'No open attendance record'; END IF;
 SELECT * INTO s FROM public.shifts WHERE id=a.shift_id FOR UPDATE;
 v_end:=(s.shift_date+s.end_time+CASE WHEN s.end_time<s.start_time THEN interval '1 day' ELSE interval '0' END) AT TIME ZONE 'Asia/Colombo';
 UPDATE public.attendance SET check_out=v_now,remarks=CASE WHEN v_now<v_end THEN concat_ws('; ',remarks,'EARLY_DEPARTURE') ELSE remarks END WHERE id=a.id;
 UPDATE public.shifts SET status='COMPLETED',allow_swap=false WHERE id=a.shift_id;
 UPDATE public.profiles SET current_shift_status='OFF_SHIFT' WHERE id=auth.uid();
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),'ATTENDANCE_CHECK_OUT','Attendance',a.id::text);
END; $$;
REVOKE ALL ON FUNCTION public.attendance_check_in(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.attendance_check_out(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attendance_check_in(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.attendance_check_out(uuid) TO authenticated;
COMMIT;
