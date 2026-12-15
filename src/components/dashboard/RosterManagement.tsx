'use client';
import { useState } from 'react';
import type { User } from '@/lib/types';
import { managementWrite } from '@/lib/supabase-auth';

export function RosterManagement({users}: {users: User[]}) {
 const [agent,setAgent]=useState('');
 const [date,setDate]=useState('');
 const [start,setStart]=useState('08:00');
 const [end,setEnd]=useState('17:00');
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [csv,setCsv]=useState('');
 const field='border rounded-lg p-2 w-full text-sm';
 function row(agentId:string, day:string, from:string, to:string) {
   const u=users.find(u=>u.agentId===agentId && u.role==='AGENT' && u.isActive);
   if(!u || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to) || from===to) throw new Error('Invalid agent ID, date or shift time.');
   return {user_id:u.id,shift_date:day,start_time:from,end_time:to,status:'SCHEDULED',location:'ON_SITE',type:from>=to?'NIGHT':Number(from.slice(0,2))>=12?'AFTERNOON':'MORNING'};
 }
 async function save(bulk:boolean) {
   setBusy(true);setMessage('');
   try {
     const rows=bulk?csv.trim().split(/\r?\n/).slice(1).filter(Boolean).map(line=>{const cells=line.split(',').map(x=>x.trim());if(cells.length!==4)throw new Error('Expected four CSV columns');return row(cells[0],cells[1],cells[2],cells[3]);}):[row(agent,date,start,end)];
     if(!rows.length || rows.length>500)throw new Error('Enter between 1 and 500 shifts.');
     await managementWrite('shifts','POST',rows);
     setMessage('Saved '+rows.length+' shift(s). Sign out and back in to refresh the roster.');
   } catch(e){setMessage(e instanceof Error?e.message:'Save failed');}finally{setBusy(false);}
 }
 return <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
 <h2 className="font-bold">Roster management</h2>
 <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void save(false);}}>
 <label>Agent<select className={field} required value={agent} onChange={e=>setAgent(e.target.value)}><option value="">Select agent</option>{users.filter(u=>u.role==='AGENT'&&u.isActive&&u.agentId).map(u=><option key={u.id} value={u.agentId}>{u.name} ({u.agentId})</option>)}</select></label>
 <label>Date<input className={field} required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
 <label>Start<input className={field} required type="time" value={start} onChange={e=>setStart(e.target.value)}/></label>
 <label>End<input className={field} required type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label>
 <button disabled={busy} className="bg-blue-600 text-white rounded-lg p-2">Create shift</button>
 </form>
 <h3 className="font-semibold">Bulk CSV import</h3><p className="text-xs text-slate-500">Header: agent_id,shift_date,start_time,end_time. Use plain comma-separated values, maximum 500 rows.</p>
 <input type="file" accept=".csv,text/csv" onChange={async e=>{const f=e.target.files?.[0];if(f)setCsv(await f.text());}}/>
 <textarea className={field} rows={5} value={csv} onChange={e=>setCsv(e.target.value)} placeholder="agent_id,shift_date,start_time,end_time"/>
 <button disabled={busy||!csv.trim()} onClick={()=>void save(true)} className="bg-slate-900 text-white rounded-lg p-2">Import CSV</button>
 <p role="status">{message}</p>
 </section>;
}
