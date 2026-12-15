BEGIN;
CREATE OR REPLACE FUNCTION public.ams_check_swap(p_a uuid,p_b uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.shifts%ROWTYPE; b public.shifts%ROWTYPE; s public.shifts%ROWTYPE; incoming public.shifts%ROWTYPE; who uuid; i integer; st timestamp; en timestamp; os timestamp; oe timestamp;
BEGIN
 SELECT * INTO a FROM public.shifts WHERE id=p_a;
 SELECT * INTO b FROM public.shifts WHERE id=p_b;
 IF a.id IS NULL OR b.id IS NULL OR a.user_id=b.user_id OR a.type IS NULL OR b.type IS NULL OR a.type='OFF_DAY' OR b.type='OFF_DAY' OR a.start_time=a.end_time OR b.start_time=b.end_time THEN RAISE EXCEPTION 'Invalid shifts'; END IF;
 FOR i IN 1..2 LOOP
 IF i=1 THEN who:=a.user_id; incoming:=b; ELSE who:=b.user_id; incoming:=a; END IF;
 st:=incoming.shift_date+incoming.start_time;
 en:=incoming.shift_date+incoming.end_time+CASE WHEN incoming.end_time<incoming.start_time THEN interval '1 day' ELSE interval '0' END;
 FOR s IN SELECT * FROM public.shifts WHERE user_id=who AND id NOT IN(p_a,p_b) AND status IS DISTINCT FROM 'CANCELLED' AND type IS DISTINCT FROM 'OFF_DAY' LOOP
 os:=s.shift_date+s.start_time;
 oe:=s.shift_date+s.end_time+CASE WHEN s.end_time<s.start_time THEN interval '1 day' ELSE interval '0' END;
 IF st<oe+interval '11 hours' AND os<en+interval '11 hours' THEN RAISE EXCEPTION 'Overlap or minimum rest violation'; END IF;
 END LOOP;
 END LOOP;
END; $$;
CREATE OR REPLACE FUNCTION public.submit_swap(p_a uuid,p_b uuid,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.shifts%ROWTYPE; b public.shifts%ROWTYPE; v_id uuid;
BEGIN
 IF NOT public.is_ams_active() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 LOCK TABLE public.shifts IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO a FROM public.shifts WHERE id=p_a;
 SELECT * INTO b FROM public.shifts WHERE id=p_b;
 IF a.id IS NULL OR b.id IS NULL OR a.user_id<>auth.uid() OR a.user_id=b.user_id OR a.allow_swap IS DISTINCT FROM true OR b.allow_swap IS DISTINCT FROM true OR a.status IS DISTINCT FROM 'SCHEDULED' OR b.status IS DISTINCT FROM 'SCHEDULED' OR coalesce(trim(p_reason),'')='' THEN RAISE EXCEPTION 'Invalid swap'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=b.user_id AND is_active) THEN RAISE EXCEPTION 'Inactive peer'; END IF;
 PERFORM public.ams_check_swap(p_a,p_b);
 INSERT INTO public.shift_swaps(requester_id,target_peer_id,requester_shift_id,target_shift_id,swap_reason) VALUES(a.user_id,b.user_id,p_a,p_b,p_reason) RETURNING id INTO v_id;
 UPDATE public.shifts SET status='SWAP_PENDING',allow_swap=false WHERE id IN(p_a,p_b);
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),'SWAP_REQUEST_INITIATED','ShiftSwap',v_id::text);
 INSERT INTO public.notifications(user_id,title,message) VALUES(b.user_id,'Shift swap request','A peer requested a shift swap.');
 RETURN v_id;
END; $$;
CREATE OR REPLACE FUNCTION public.review_swap(p_id uuid,p_status text,p_notes text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.shift_swaps%ROWTYPE; supervisor boolean;
BEGIN
 IF NOT public.is_ams_active() THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 LOCK TABLE public.shifts IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO s FROM public.shift_swaps WHERE id=p_id FOR UPDATE;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Unknown swap'; END IF;
 supervisor:=auth.uid() NOT IN(s.requester_id,s.target_peer_id) AND (public.is_ams_admin() OR (public.is_ams_supervisor(s.requester_id) AND public.is_ams_supervisor(s.target_peer_id)));
 IF NOT coalesce((s.status='PENDING_PEER' AND auth.uid()=s.target_peer_id AND p_status IN('PEER_ACCEPTED','REJECTED')) OR (s.status='PEER_ACCEPTED' AND supervisor AND p_status IN('APPROVED_BY_TL','REJECTED')) OR (s.status IN('PENDING_PEER','PEER_ACCEPTED') AND auth.uid()=s.requester_id AND p_status='CANCELLED'),false) THEN RAISE EXCEPTION 'Invalid transition or permission'; END IF;
 IF p_status='APPROVED_BY_TL' THEN
 IF (SELECT count(*) FROM public.shifts WHERE status='SWAP_PENDING' AND ((id=s.requester_shift_id AND user_id=s.requester_id) OR (id=s.target_shift_id AND user_id=s.target_peer_id)))<>2 THEN RAISE EXCEPTION 'Roster changed'; END IF;
 PERFORM public.ams_check_swap(s.requester_shift_id,s.target_shift_id);
 UPDATE public.shifts SET user_id=CASE WHEN id=s.requester_shift_id THEN s.target_peer_id ELSE s.requester_id END,status='SCHEDULED',allow_swap=true WHERE id IN(s.requester_shift_id,s.target_shift_id);
 ELSIF p_status IN('REJECTED','CANCELLED') THEN
 UPDATE public.shifts SET status='SCHEDULED',allow_swap=true WHERE id IN(s.requester_shift_id,s.target_shift_id) AND status='SWAP_PENDING';
 END IF;
 UPDATE public.shift_swaps SET status=p_status,updated_at=now(),approval_notes=p_notes,peer_accepted_at=CASE WHEN p_status='PEER_ACCEPTED' THEN now() ELSE peer_accepted_at END,approver_id=CASE WHEN supervisor THEN auth.uid() ELSE approver_id END,approved_at=CASE WHEN p_status='APPROVED_BY_TL' THEN now() ELSE approved_at END WHERE id=p_id;
 INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),'SWAP_'||p_status,'ShiftSwap',p_id::text);
 INSERT INTO public.notifications(user_id,title,message) SELECT DISTINCT x,'Shift swap updated',p_status FROM unnest(ARRAY[s.requester_id,s.target_peer_id]) x WHERE x<>auth.uid();
END; $$;
REVOKE ALL ON FUNCTION public.ams_check_swap(uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_swap(uuid,uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_swap(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_swap(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_swap(uuid,text,text) TO authenticated;
COMMIT;
