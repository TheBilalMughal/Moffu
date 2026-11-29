import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

function discountForTier(tier: string, cfg: {
  bronze_discount_pct: number;
  silver_discount_pct: number;
  gold_discount_pct: number;
  platinum_discount_pct: number;
}): number {
  switch (tier) {
    case 'platinum': return Number(cfg.platinum_discount_pct);
    case 'gold':     return Number(cfg.gold_discount_pct);
    case 'silver':   return Number(cfg.silver_discount_pct);
    default:         return Number(cfg.bronze_discount_pct);
  }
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

    const { org_id } = await req.json();
    if (!org_id) return json({ error: 'Missing org_id' }, 400);

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Verify org exists
    const { data: org } = await admin.from('organizations').select('id, name').eq('id', org_id).single();
    if (!org) return json({ error: 'Business not found' }, 404);

    // Load points config
    const { data: cfg } = await admin.from('points_config').select('*').single();
    if (!cfg) return json({ error: 'Points config not found' }, 500);

    // Load consumer user
    const { data: cu } = await admin.from('consumer_users').select('total_points, tier').eq('id', user.id).single();
    if (!cu) return json({ error: 'Consumer account not found' }, 404);

    const totalPoints = cu.total_points as number;
    if (totalPoints <= 0) return json({ error: 'No points to redeem', no_points: true }, 400);

    // Block duplicate pending redemption (unverified) at same business today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { data: existing } = await admin
      .from('redemptions')
      .select('id')
      .eq('user_id', user.id)
      .eq('business_id', org_id)
      .gte('redeemed_at', todayStart.toISOString())
      .is('staff_verified_at', null)
      .maybeSingle();

    if (existing) return json({ error: 'You already have a pending redemption at this business today', already_pending: true }, 409);

    const tier = cu.tier as string;
    const discountPct = discountForTier(tier, cfg);

    // Create redemption record
    const { data: redemption, error: redErr } = await admin
      .from('redemptions')
      .insert({
        user_id: user.id,
        business_id: org_id,
        points_used: totalPoints,
        discount_pct: discountPct,
      })
      .select('id')
      .single();

    if (redErr || !redemption) return json({ error: 'Failed to create redemption' }, 500);

    // Deduct all points + log transaction
    await admin.from('points_transactions').insert({
      user_id: user.id,
      action_type: 'redemption',
      points: -totalPoints,
      business_id: org_id,
      note: `Redeemed ${discountPct}% discount at ${org.name}`,
    });

    // Reset total_points to 0 and tier back to bronze
    const newTier = tierFor(0, cfg);
    await admin.from('consumer_users').update({
      total_points: 0,
      tier: newTier,
    }).eq('id', user.id);

    // Return short code = first 8 chars of UUID (uppercase, no dashes)
    const code = redemption.id.replace(/-/g, '').substring(0, 8).toUpperCase();

    return json({
      redemption_id: redemption.id,
      code,
      discount_pct: discountPct,
      points_used: totalPoints,
      business_name: org.name,
      tier_used: tier,
    });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
