import { createServerFn } from '@tanstack/react-start';
import { verifyDevToken } from '../dev/devtoken';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const devGambleLog = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { token: string }) => i)
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId, "gamble");
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: spins, error } = await db.from('slot_spins').select('id,user_id,bet,won,payout,reels,balance_after,created_at,spin_kind,rescue_status').order('created_at', { ascending: false }).limit(200);
    if (error) throw new Error('Could not load spins');
    const ids = [...new Set((spins ?? []).map((s) => s.user_id))];
    const { data: profiles } = ids.length ? await db.from('profiles').select('id,username').in('id', ids) : { data: [] };
    const names = new Map((profiles ?? []).map((p) => [p.id, p.username]));
    return (spins ?? []).map((s) => ({ ...s, username: names.get(s.user_id) ?? 'unknown' }));
  });
