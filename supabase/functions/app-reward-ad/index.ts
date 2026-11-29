import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const AD_REWARD_PTS = 5;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function tierFor(points: number, cfg: { silver_min: number; gold_min: number; platinum_min: number }): string {
  if (points >= cfg.platinum_min) return 'platinum';
  if (points >= cfg.gold_min) return 'gold';
  if (points >= cfg.silver_min) return 'silver';
  return 'bronze';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Missing authorization header' }, 401);

    const anonClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user }, error: authErr } = await anonClient.auth.getUser();
    if (authErr || !user) return json({ error: 'Unauthorized' }, 401);

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Rate limit: 1 ad reward per user per day
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { data: existing } = await admin
      .from('points_transactions')
      .select('id')
      .eq('user_id', user.id)
      .eq('action_type', 'ad_reward')
      .gte('created_at', todayStart.toISOString())
      .maybeSingle();

    if (existing) return json({ error: 'Already earned ad reward today', already_claimed: true }, 409);

    // Load points config for tier calculation
    const { data: cfg } = await admin.from('points_config').select('*').single();
    if (!cfg) return json({ error: 'Points config not found' }, 500);

    // Load consumer user
    const { data: cu } = await admin.from('consumer_users').select('total_points').eq('id', user.id).single();
    if (!cu) return json({ error: 'Consumer account not found' }, 404);

    const newTotal = (cu.total_points as number) + AD_REWARD_PTS;
    const newTier  = tierFor(newTotal, cfg);

    // Insert transaction
    await admin.from('points_transactions').insert({
      user_id: user.id,
      action_type: 'ad_reward',
      points: AD_REWARD_PTS,
      note: 'Watched an ad',
    });

    // Update total_points + tier
    await admin.from('consumer_users').update({
      total_points: newTotal,
      tier: newTier,
    }).eq('id', user.id);

    return json({ awarded: AD_REWARD_PTS, total_points: newTotal, tier: newTier });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
