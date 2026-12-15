'use client';
import {useEffect,useState} from 'react';
import {amsRpc,supabaseRead} from '@/lib/supabase-auth';
import type {User,Shift} from '@/lib/types';
type RecordRow={id:string;user_id:string;shift_id:string;attendance_date:string;check_in:string|null;check_out:string|null;status:string;remarks:string|null};
export function AttendancePanel({user,shifts,onRefresh}:{user:User;shifts:Shift[];onRefresh:()=>void}){
 const [records,setRecords]=useState<RecordRow[]>([]),[now,setNow]=useState(Date.now()),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [loaded,setLoaded]=useState(false);
 async function load(){const rows=await supabaseRead('attendance?select=*&order=attendance_date.desc&limit=100');setRecords(rows);setLoaded(true);}
 useEffect(()=>{load().catch(e=>setMessage(e.message));const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[user.id]);
 const open=records.find(r=>r.user_id===user.id&&r.check_in&&!r.check_out);
 const eligible=shifts.filter(s=>{const start=Date.parse(s.shiftDate+'T'+s.startTime+':00+05:30');let end=Date.parse(s.shiftDate+'T'+s.endTime+':00+05:30');if(end<start)end+=86400000;return s.userId===user.id&&s.status==='SCHEDULED'&&s.type!=='OFF_DAY'&&now>=start-1800000&&now<end;});
 const duration=open?.check_in?Math.max(0,Math.floor((now-Date.parse(open.check_in))/1000)):0;
 const fmt=(n:number)=>String(n).padStart(2,'0');
 async function act(name:string,args:Record<string,unknown>){setBusy(true);setMessage('');try{await amsRpc(name,args);onRefresh();await load();setMessage('Attendance saved.');}catch(e){setMessage(e instanceof Error?e.message:'Operation failed');}finally{setBusy(false);}}
 return <section className="rounded-2xl border border-slate-200 p-5 space-y-4"><h2 className="text-lg font-bold">Attendance Management</h2><p className="text-sm">Sri Lanka time: {new Date(now).toLocaleString('en-GB',{timeZone:'Asia/Colombo'})}</p>
 {open?<div className="space-y-2"><p>Working duration: {fmt(Math.floor(duration/3600))}:{fmt(Math.floor(duration/60)%60)}:{fmt(duration%60)}</p><button disabled={busy} className="rounded-lg bg-red-700 text-white px-4 py-2" onClick={()=>act('attendance_check_out',{p_attendance:open.id})}>Check Out</button></div>:eligible.map(s=><div key={s.id} className="flex flex-wrap items-center gap-3"><span>{s.shiftDate} · {s.startTime} – {s.endTime}</span><button disabled={busy||!loaded} className="rounded-lg bg-blue-700 text-white px-4 py-2" onClick={()=>act('attendance_check_in',{p_shift:s.id})}>Check In</button></div>)}
 {!open&&!eligible.length&&<p>No shift in the check-in window.</p>}<p role="status">{message}</p><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr><th>Date</th><th>Check in</th><th>Check out</th><th>Status</th></tr></thead><tbody>{records.map(r=><tr key={r.id} className="border-t"><td>{r.attendance_date}</td><td>{r.check_in?new Date(r.check_in).toLocaleString('en-GB',{timeZone:'Asia/Colombo'}):'—'}</td><td>{r.check_out?new Date(r.check_out).toLocaleString('en-GB',{timeZone:'Asia/Colombo'}):'—'}</td><td>{r.status} {r.remarks||''}</td></tr>)}</tbody></table></div></section>;
}
