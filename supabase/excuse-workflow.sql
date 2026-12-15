BEGIN;
CREATE OR REPLACE FUNCTION public.submit_excuse(p_category text,p_sub_category text,p_reason text,p_from timestamptz,p_to timestamptz,p_remarks text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT public.is_ams_active() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF p_category IS NULL OR p_category NOT IN ('SYSTEM_FAILURE','LEARNING_TRAINING','MEETINGS','MISCELLANEOUS','HEALTH_EMERGENCY') OR coalesce(trim(p_reason),'')='' OR p_from IS NULL OR p_to IS NULL OR p_to<=p_from THEN RAISE EXCEPTION 'Invalid excuse'; END IF;
 INSERT INTO public.excuse_logs(user_id,category,sub_category,reason,from_time,to_time,remarks)
 VALUES(auth.uid(),p_category,p_sub_category,p_reason,p_from,p_to,p_remarks) RETURNING id INTO v_id;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),'EXCUSE_LOGGED','ExcuseLog',v_id::text);
 RETURN v_id;
END; $$;
CREATE OR REPLACE FUNCTION public.review_excuse(p_id uuid,p_status text,p_notes text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid;
BEGIN
 SELECT user_id INTO v_user FROM public.excuse_logs WHERE id=p_id AND status='PENDING' FOR UPDATE;
 IF v_user IS NULL OR v_user=auth.uid() OR NOT (public.is_ams_admin() OR public.is_ams_supervisor(v_user)) THEN RAISE EXCEPTION 'Unauthorized or no pending request'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('APPROVED','REJECTED') THEN RAISE EXCEPTION 'Invalid status'; END IF;
 UPDATE public.excuse_logs SET status=p_status,approver_id=auth.uid(),approval_notes=p_notes,reviewed_at=now() WHERE id=p_id;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),'EXCUSE_'||p_status,'ExcuseLog',p_id::text);
 INSERT INTO public.notifications(user_id,title,message,type) VALUES(v_user,'Excuse reviewed','Your excuse was '||lower(p_status),'INFO');
END; $$;
REVOKE ALL ON FUNCTION public.submit_excuse(text,text,text,timestamptz,timestamptz,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_excuse(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_excuse(text,text,text,timestamptz,timestamptz,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_excuse(uuid,text,text) TO authenticated;
COMMIT;
