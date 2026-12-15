import type { User } from './types';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let accessToken: string | null = null;
export function signOut() { accessToken = null; }
export async function supabaseRead(path: string) {
  if (!url || !key || !accessToken) throw new Error('Sign in required');
  const res = await fetch(url + '/rest/v1/' + path, { headers: { apikey: key, Authorization: 'Bearer ' + accessToken }, cache: 'no-store' });
  if (!res.ok) throw new Error('Unable to load database records');
  return res.json();
}
export async function signIn(email: string, password: string): Promise<User> {
  if (!url || !key) throw new Error('Supabase configuration is missing.');
  const auth = await fetch(url + '/auth/v1/token?grant_type=password', {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!auth.ok) throw new Error('Sign in failed. Check your email and password.');
  const session = await auth.json();
  const res = await fetch(url + '/rest/v1/profiles?select=*,departments(name),shift_groups(name)&id=eq.' + encodeURIComponent(session.user.id), {
    headers: { apikey: key, Authorization: 'Bearer ' + session.access_token }
  });
  if (!res.ok) throw new Error('Unable to load your account profile.');
  const [p] = await res.json();
  if (!p || !p.is_active) throw new Error('Your account is not active.');
  accessToken = session.access_token;
  return { id: p.id, name: p.name, email: p.email, role: p.role, agentId: p.agent_id || '', department: p.departments?.name || '', shiftGroup: p.shift_groups?.name || '', avatarUrl: p.avatar_url, isActive: p.is_active, currentShiftStatus: p.current_shift_status || 'OFF_SHIFT' };
}

export async function managementWrite(path: string, method: 'POST' | 'PATCH', data: unknown) {
  if (!url || !key || !accessToken) throw new Error('Sign in required');
  const res = await fetch(url + '/rest/v1/' + path, {
    method, headers: { apikey: key, Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error('Save failed: ' + (await res.json()).message);
}

export async function amsRpc(name:string, args:Record<string,unknown>) {
 if (!url || !key || !accessToken) throw new Error('Sign in required');
 const res=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify(args)});
 if(!res.ok) throw new Error((await res.json()).message || 'Operation failed');
 const body=await res.text();
 return body ? JSON.parse(body) : null;
}
