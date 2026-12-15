'use client';
import {useEffect,useState} from 'react';
import type {User} from '@/lib/types';
import {supabaseRead,managementWrite} from '@/lib/supabase-auth';
type Option={id:string;name:string;department_id?:string};
export function AgentManagement({users}:{users:User[]}) {
 const [id,setId]=useState(''),[name,setName]=useState(''),[agent,setAgent]=useState(''),[dept,setDept]=useState(''),[group,setGroup]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 const [departments,setDepartments]=useState<Option[]>([]),[groups,setGroups]=useState<Option[]>([]);
 useEffect(()=>{Promise.all([supabaseRead('departments?select=id,name'),supabaseRead('shift_groups?select=id,name,department_id')]).then(([d,g])=>{setDepartments(d);setGroups(g);}).catch(()=>setMsg('Unable to load departments and groups.'));},[]);
 function choose(value:string){setId(value);const u=users.find(x=>x.id===value);setName(u?.name||'');setAgent(u?.agentId||'');setDept(departments.find(d=>d.name===u?.department)?.id||'');setGroup(groups.find(g=>g.name===u?.shiftGroup)?.id||'');setMsg('');}
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setMsg('');try{await managementWrite('profiles?id=eq.'+encodeURIComponent(id),'PATCH',{name:name.trim(),agent_id:agent.trim(),department_id:dept||null,shift_group_id:group||null});setMsg('Profile saved. Sign out and back in to refresh the directory.');}catch(e){setMsg(e instanceof Error?e.message:'Save failed');}finally{setBusy(false);}}
 const field='w-full border rounded-lg p-2';
 return <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"><h2 className="font-bold">Agent management</h2><p className="text-xs text-slate-500">Create login accounts in Supabase Authentication first, then assign their workforce details here.</p><form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
 <label>Agent account<select className={field} required value={id} onChange={e=>choose(e.target.value)}><option value="">Select account</option>{users.filter(u=>u.role==='AGENT').map(u=><option key={u.id} value={u.id}>{u.name} — {u.email}</option>)}</select></label>
 <label>Full name<input className={field} required value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>Agent ID<input className={field} required value={agent} onChange={e=>setAgent(e.target.value)}/></label>
 <label>Department<select className={field} value={dept} onChange={e=>{setDept(e.target.value);setGroup('');}}><option value="">Unassigned</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
 <label>Shift group<select className={field} value={group} onChange={e=>setGroup(e.target.value)}><option value="">Unassigned</option>{groups.filter(g=>g.department_id===dept).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
 <button disabled={busy||!id||!name.trim()||!agent.trim()} className="bg-blue-600 text-white rounded-lg p-2 self-end">Save agent details</button></form><p role="status">{msg}</p></section>;
}
