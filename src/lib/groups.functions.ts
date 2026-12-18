import { createServerFn } from '@tanstack/react-start';
import { verifyDevToken } from './dev/devtoken';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const devGroupList = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { token: string }) => i)
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId, "groups");
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: groups, error } = await db.from('groups').select('id,name,custom_id,owner_id,visibility,boost_count,partnered').order('created_at', { ascending: false });
    if (error) throw new Error('Could not load groups');
    const [{ data: profiles }, { data: members }, { data: boosts }, { data: requests }, { data: podium }] = await Promise.all([
      db.from('profiles').select('id,username,display_name'), db.from('group_members').select('group_id'),
      db.from('group_boosts').select('group_id,user_id,quantity'), db.from('partner_requests').select('*').order('created_at', { ascending: false }), db.from('partner_podium').select('*'),
    ]);
    return (groups ?? []).map(g => ({ ...g, owner: profiles?.find(p => p.id === g.owner_id), memberCount: members?.filter(m => m.group_id === g.id).length ?? 0,
      boosters: (boosts ?? []).filter(b => b.group_id === g.id).map(b => `${profiles?.find(p => p.id === b.user_id)?.username ?? 'Deleted account'}${b.quantity > 1 ? ` ×${b.quantity}` : ''}`),
      requests: (requests ?? []).filter(r => r.group_id === g.id), place: podium?.find(p => p.group_id === g.id)?.place ?? null }));
  });

export const devPartnerDecision = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { token: string; groupId: string; requestId?: string | undefined; place?: number | undefined; deny?: boolean }) => i)
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    if (data.deny && !data.requestId) throw new Error('Choose a request');
    const result = data.deny
      ? await db.rpc('deny_partner_request', { _request: data.requestId ?? '' })
      : await db.rpc('place_partner_group', { _gid: data.groupId, _place: data.place ?? 0, ...(data.requestId ? { _request: data.requestId } : {}) });
    if (result.error) throw new Error(result.error.message);
    return { ok: true };
  });

export const devGroupMessages = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { token: string; groupId: string; reason: string; before?: string | undefined }) => i)
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId, "group-checker");
    if (typeof data.reason !== 'string' || data.reason.trim().length < 10 || data.reason.length > 500) throw new Error('Provide an investigation reason of 10–500 characters');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: group, error: groupError } = await db.from('groups').select('id,name,custom_id').eq('custom_id', data.groupId.trim().replace(/^#/, '')).maybeSingle();
    if (groupError || !group) throw new Error('No group matches that ID');
    const { error: auditError } = await db.from('admin_audit_log').insert({ actor: 'developer', action: 'group_messages_viewed', target: group.id, details: { reason: data.reason.trim(), before: data.before ?? null } });
    if (auditError) throw new Error('Could not record the investigation');
    let query = db.from('group_messages').select('id,body,gif_url,sender_id,created_at').eq('group_id', group.id).order('created_at', { ascending: false }).limit(100);
    if (data.before) query = query.lt('created_at', data.before);
    const { data: messages, error } = await query;
    if (error) throw new Error('Could not load messages');
    const ids = [...new Set((messages ?? []).map(m => m.sender_id))];
    const { data: profiles } = ids.length ? await db.from('profiles').select('id,username,display_name').in('id', ids) : { data: [] };
    return { group, messages: (messages ?? []).map(m => ({ ...m, username: profiles?.find(p => p.id === m.sender_id)?.username ?? 'Deleted account' })), next: messages?.length === 100 ? messages[99]?.created_at : undefined };
  });
export const devSetBoostAllowance = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { token: string; username: string; extraBoosts: number }) => {
    if (!/^[a-zA-Z0-9_.]{1,24}$/.test(i.username) || !Number.isInteger(i.extraBoosts) || i.extraBoosts < 0 || i.extraBoosts > 100) throw new Error('Invalid input');
    return i;
  })
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: profile } = await db.from('profiles').select('id,username').ilike('username', data.username).maybeSingle();
    if (!profile) throw new Error('No account with that username');
    const { error } = await db.from('user_boost_allowances').upsert({ user_id: profile.id, extra_boosts: data.extraBoosts, updated_at: new Date().toISOString() });
    if (error) throw new Error('Could not save allowance');
    await db.from('admin_audit_log').insert({ actor: 'developer', action: 'boost_allowance', target: profile.username, details: { extraBoosts: data.extraBoosts } });
    return { username: profile.username, extraBoosts: data.extraBoosts, totalBoosts: 2 + data.extraBoosts };
  });
