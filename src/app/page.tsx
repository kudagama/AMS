'use client';

import React, { useState, useEffect } from 'react';
import { 
  User, 
  Shift, 
  ShiftSwap, 
  ExcuseLog, 
  AuditLog, 
  AppNotification, 
  ExcuseStatus,
  SwapStatus
} from '@/lib/types';
import { supabaseRead, signOut, amsRpc, managementWrite } from '@/lib/supabase-auth';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import { ShiftSwapModal } from '@/components/shifts/ShiftSwapModal';
import { ExcuseFormModal } from '@/components/excuses/ExcuseFormModal';
import { LoginView } from '@/components/auth/LoginView';
import { AgentPortal } from '@/components/portals/AgentPortal';
import { AdminPortal } from '@/components/portals/AdminPortal';

import { AttendanceReports } from '@/components/dashboard/AttendanceReports';
import { AttendancePanel } from '@/components/dashboard/AttendancePanel';
import { Bell, X } from 'lucide-react';

function AMSAppContent() {
  const { toast } = useToast();

  // App state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [revision, setRevision] = useState(0);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);

  // Domain datasets
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [swaps, setSwaps] = useState<ShiftSwap[]>([]);
  const [excuses, setExcuses] = useState<ExcuseLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Modals state
  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
  const [isExcuseModalOpen, setIsExcuseModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [preselectedShiftForSwap, setPreselectedShiftForSwap] = useState<string | undefined>(undefined);

  // Theme synchronization
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const userId = currentUser?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    async function load() {
      try {
        const [profiles, roster, alerts, exceptionRows, swapRows, auditRows] = await Promise.all([
          supabaseRead('profiles?select=*,departments(name),shift_groups(name)'),
          supabaseRead('shifts?select=*'),
          supabaseRead('notifications?select=*&order=created_at.desc'),
          supabaseRead('excuse_logs?select=*&order=created_at.desc'),
          supabaseRead('shift_swaps?select=*&order=created_at.desc'),
          supabaseRead('audit_logs?select=*&order=created_at.desc')
        ]);
        if (!active) return;
        const users: User[] = profiles.map((p: any) => ({id:p.id,name:p.name,email:p.email,role:p.role,agentId:p.agent_id || '',department:p.departments?.name || '',shiftGroup:p.shift_groups?.name || '',isActive:p.is_active,currentShiftStatus:p.current_shift_status,avatarUrl:p.avatar_url}));
        setAllUsers(users);
        setExcuses(exceptionRows.map((e: any) => { const u=users.find(x=>x.id===e.user_id); return {id:e.id,userId:e.user_id,userName:u?.name||'Agent',agentId:u?.agentId||'',department:u?.department||'',shiftGroup:u?.shiftGroup,category:e.category,subCategory:e.sub_category||'',reason:e.reason||'',remarks:e.remarks,fromTime:e.from_time,toTime:e.to_time,durationMinutes:e.duration_minutes,status:e.status,tlApproverId:e.approver_id,tlFeedback:e.approval_notes,reviewedAt:e.reviewed_at,createdAt:e.created_at,updatedAt:e.reviewed_at||e.created_at}; }));
        const mappedShifts: Shift[] = roster.map((s: any) => ({id:s.id,userId:s.user_id,userName:users.find(u=>u.id===s.user_id)?.name,shiftDate:s.shift_date,startTime:s.start_time.slice(0,5),endTime:s.end_time.slice(0,5),type:s.type || 'MORNING',shiftCode:s.shift_code,status:s.status,location:s.location || 'ON_SITE',notes:s.notes,allowSwap:s.allow_swap}));
        setShifts(mappedShifts);
        setSwaps(swapRows.flatMap((s:any) => { const a=mappedShifts.find(x=>x.id===s.requester_shift_id), b=mappedShifts.find(x=>x.id===s.target_shift_id); if(!a||!b)return []; const u=users.find(x=>x.id===s.requester_id), v=users.find(x=>x.id===s.target_peer_id); return [{id:s.id,requesterId:s.requester_id,requesterName:u?.name||'Agent',requesterAgentId:u?.agentId||'',requesterShiftId:a.id,requesterShift:a,requesterGroup:u?.shiftGroup,targetPeerId:s.target_peer_id,targetPeerName:v?.name||'Agent',targetPeerAgentId:v?.agentId||'',targetShiftId:b.id,targetShift:b,targetGroup:v?.shiftGroup,status:s.status,swapReason:s.swap_reason,peerRespondedAt:s.peer_accepted_at,tlApproverId:s.approver_id,tlNotes:s.approval_notes,tlReviewedAt:s.approved_at,conflictCheckPassed:true,createdAt:s.created_at,updatedAt:s.updated_at}]; }));
        setAuditLogs(auditRows.map((a:any)=>({id:a.id,actorId:a.actor_id,actorName:users.find(u=>u.id===a.actor_id)?.name||'Unknown',actorRole:users.find(u=>u.id===a.actor_id)?.role||'AGENT',action:a.action,entity:a.entity_type,entityId:a.entity_id,details:a.details||{},createdAt:a.created_at})));
        setNotifications(alerts.map((n: any) => ({id:n.id,title:n.title,message:n.message,type:n.type.toLowerCase(),timestamp:n.created_at,read:n.is_read})));
      } catch (e) { if(active) toast({type:'error',title:'Unable to load Supabase data',message:e instanceof Error?e.message:'Try signing in again.'}); }
    }
    void load();
    return () => { active = false; };
  }, [userId, revision]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let running = false;
    async function refreshAlerts() {
      if (running) return;
      running = true;
      try {
        const rows = await supabaseRead('notifications?select=*&order=created_at.desc&limit=100');
        if (active) setNotifications(rows.map((n:any)=>({id:n.id,title:n.title,message:n.message,type:n.type.toLowerCase(),timestamp:n.created_at,read:n.is_read})));
      } catch { /* Keep existing alerts on transient failure. */ }
      finally { running = false; }
    }
    const timer = setInterval(refreshAlerts,15000);
    return ()=>{active=false;clearInterval(timer);};
  },[userId]);

  if (!currentUser) {
    return <LoginView onLogin={(user) => setCurrentUser(user)} availableUsers={allUsers} />;
  }

  const isSupervisor = currentUser.role === 'TEAM_LEADER' || currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';

  // Handlers
  const handleOpenSwapModal = (shiftId?: string) => {
    setPreselectedShiftForSwap(shiftId);
    setIsSwapModalOpen(true);
  };

  const handleSwapCreated = async (newSwap: ShiftSwap) => {
    try { await amsRpc('submit_swap',{p_a:newSwap.requesterShiftId,p_b:newSwap.targetShiftId,p_reason:newSwap.swapReason}); setRevision(v=>v+1); toast({type:'success',title:'Swap requested'}); } catch(e) { toast({type:'error',title:'Not saved',message:e instanceof Error?e.message:'Operation failed'}); }
  };

  const handleUpdateSwapStatus = async (
    swapId: string,
    newStatus: SwapStatus,
    notes?: string,
    approverId?: string
  ) => {
    try { await amsRpc('review_swap',{p_id:swapId,p_status:newStatus,p_notes:notes||null}); setRevision(v=>v+1); toast({type:'success',title:'Swap updated'}); } catch(e) { toast({type:'error',title:'Not saved',message:e instanceof Error?e.message:'Operation failed'}); }
  };

  const handleExcuseCreated = async (newExcuse: ExcuseLog) => {
    try { await amsRpc('submit_excuse',{p_category:newExcuse.category,p_sub_category:newExcuse.subCategory,p_reason:newExcuse.reason,p_from:newExcuse.fromTime,p_to:newExcuse.toTime,p_remarks:newExcuse.remarks||null}); setRevision(v=>v+1); toast({type:'success',title:'Saved successfully'}); } catch(e) { toast({type:'error',title:'Not saved',message:e instanceof Error?e.message:'Operation failed'}); }
  };

  const handleUpdateExcuseStatus = async (
    excuseId: string, 
    status: ExcuseStatus, 
    feedback?: string
  ) => {
    try { await amsRpc('review_excuse',{p_id:excuseId,p_status:status,p_notes:feedback||null}); setRevision(v=>v+1); toast({type:'success',title:'Saved successfully'}); } catch(e) { toast({type:'error',title:'Not saved',message:e instanceof Error?e.message:'Operation failed'}); }
  };

  return (
    <>
      {isSupervisor ? (
        <AdminPortal
          currentUser={currentUser}
          allUsers={allUsers}
          shifts={shifts}
          swaps={swaps}
          excuses={excuses}
          auditLogs={auditLogs}
          notifications={notifications}
          onSwitchUser={() => toast({type:'info',title:'Sign out to change accounts'})}
          onSwitchToAgentPortal={() => toast({type:'info',title:'Sign in with an agent account'})}
          onOpenSwapModal={handleOpenSwapModal}
          onOpenExcuseModal={() => setIsExcuseModalOpen(true)}
          onUpdateSwapStatus={handleUpdateSwapStatus}
          onUpdateExcuseStatus={handleUpdateExcuseStatus}
          isDarkMode={isDarkMode}
          onToggleTheme={() => setIsDarkMode(!isDarkMode)}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          onLogout={() => { signOut(); setCurrentUser(null); setAllUsers([]); setShifts([]); setSwaps([]); setExcuses([]); setAuditLogs([]); setNotifications([]); setIsNotificationsOpen(false); }}
        />
      ) : (
        <AgentPortal
          currentUser={currentUser}
          allUsers={allUsers}
          shifts={shifts}
          swaps={swaps}
          excuses={excuses}
          notifications={notifications}
          onSwitchUser={() => toast({type:'info',title:'Sign out to change accounts'})}
          onSwitchToAdminPortal={() => toast({type:'info',title:'Sign in with an administrator account'})}
          onOpenSwapModal={handleOpenSwapModal}
          onOpenExcuseModal={() => setIsExcuseModalOpen(true)}
          onUpdateSwapStatus={handleUpdateSwapStatus}
          onUpdateExcuseStatus={handleUpdateExcuseStatus}
          isDarkMode={isDarkMode}
          onToggleTheme={() => setIsDarkMode(!isDarkMode)}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          onLogout={() => { signOut(); setCurrentUser(null); setAllUsers([]); setShifts([]); setSwaps([]); setExcuses([]); setAuditLogs([]); setNotifications([]); setIsNotificationsOpen(false); }}
        />
      )}

      <div className="mx-auto max-w-7xl px-4 py-6"><AttendancePanel key={currentUser.id} user={currentUser} shifts={shifts} onRefresh={()=>setRevision(v=>v+1)}/></div>
      {isSupervisor && <div className="mx-auto max-w-7xl px-4 py-6"><AttendanceReports key={currentUser.id} users={allUsers}/></div>}
      {/* Shift Swap Modal */}
      <ShiftSwapModal
        isOpen={isSwapModalOpen}
        onClose={() => setIsSwapModalOpen(false)}
        currentUser={currentUser}
        allUsers={allUsers}
        allShifts={shifts}
        initialShiftId={preselectedShiftForSwap}
        onSwapCreated={handleSwapCreated}
      />

      {/* Excuse Submission Modal */}
      <ExcuseFormModal
        isOpen={isExcuseModalOpen}
        onClose={() => setIsExcuseModalOpen(false)}
        currentUser={currentUser}
        onExcuseCreated={handleExcuseCreated}
      />

      {/* Notifications Drawer */}
      {isNotificationsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm h-full bg-slate-900 border-l border-slate-800 p-6 flex flex-col justify-between shadow-2xl">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-white">Notifications & Alerts ({notifications.filter(n=>!n.read).length} unread)</h3>
                </div>
                <button
                  onClick={() => setIsNotificationsOpen(false)}
                  className="p-1 rounded text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 space-y-3 overflow-y-auto max-h-[calc(100vh-140px)]">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={'p-3.5 rounded-xl border bg-slate-950/70 space-y-1 '+(n.read?'border-slate-800':'border-sky-500')}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-white">{n.title}</p>
                      <span className="text-[10px] text-slate-500">{new Date(n.timestamp).toLocaleString('en-GB',{timeZone:'Asia/Colombo'})}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{n.message}</p>
                    {!n.read && <button className="text-xs text-sky-400" onClick={async()=>{try{await managementWrite('notifications?id=eq.'+encodeURIComponent(n.id)+'&user_id=eq.'+encodeURIComponent(currentUser.id),'PATCH',{is_read:true});setNotifications(prev=>prev.map(x=>x.id===n.id?{...x,read:true}:x));}catch(e){toast({type:'error',title:'Unable to mark alert as read'});}}}>Mark as read</button>}
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={async () => {
                try {
                  await managementWrite('notifications?user_id=eq.'+encodeURIComponent(currentUser.id)+'&is_read=eq.false','PATCH',{is_read:true});
                  setNotifications(prev=>prev.map(n=>({...n,read:true})));
                  setRevision(v=>v+1);
                  toast({type:'success',title:'Alerts marked as read'});
                } catch(e) { toast({type:'error',title:'Unable to mark alerts as read',message:e instanceof Error?e.message:'Try again'}); }
              }}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-750 text-xs font-medium text-slate-300 transition-colors"
            >
              Mark All as Read
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default function Home() {
  return (
    <ToastProvider>
      <AMSAppContent />
    </ToastProvider>
  );
}
