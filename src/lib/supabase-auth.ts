import type { User } from './types';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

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
  return { id: p.id, name: p.name, email: p.email, role: p.role, agentId: p.agent_id || '', department: p.departments?.name || '', shiftGroup: p.shift_groups?.name || '', avatarUrl: p.avatar_url, isActive: p.is_active, currentShiftStatus: p.current_shift_status || 'OFF_SHIFT' };
}
