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

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Missing authorization header' }, 401);

    // Verify consumer user via anon client + JWT
    const anonClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user }, error: authErr } = await anonClient.auth.getUser();
    if (authErr || !user) return json({ error: 'Unauthorized' }, 401);

    const { org_id } = await req.json();
    if (!org_id) return json({ error: 'Missing org_id' }, 400);

    // Service-role client for all mutations
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Check org exists
    const { data: org } = await admin.from('organizations').select('id, name').eq('id', org_id).single();
    if (!org) return json({ error: 'Business not found' }, 404);

    // Load points config
    const { data: cfg } = await admin.from('points_config').select('*').single();
    if (!cfg || !cfg.qr_scan_enabled) return json({ error: 'QR scan points are disabled' }, 403);

    // Rate limit: 1 scan per business per day per user
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { data: existing } = await admin
      .from('qr_scans')
      .select('id')
      .eq('user_id', user.id)
      .eq('business_id', org_id)
      .gte('scanned_at', todayStart.toISOString())
      .maybeSingle();

    if (existing) return json({ error: 'Already scanned this business today', already_scanned: true }, 409);

    const pts = cfg.qr_scan_points as number;

    // Insert qr_scan row
    await admin.from('qr_scans').insert({
      user_id: user.id,
      business_id: org_id,
      scanned_at: new Date().toISOString(),
      points_awarded: pts,
    });

    // Insert points_transaction
    await admin.from('points_transactions').insert({
      user_id: user.id,
      action_type: 'qr_scan',
      points: pts,
      business_id: org_id,
      note: `Scanned QR at ${org.name}`,
    });

    // Update consumer_users.total_points and recalculate tier
    const { data: cu } = await admin.from('consumer_users').select('total_points').eq('id', user.id).single();
    const newTotal = (cu?.total_points ?? 0) + pts;
    const newTier = tierFor(newTotal, cfg);

    await admin.from('consumer_users').update({
      total_points: newTotal,
      tier: newTier,
      last_scan_at: new Date().toISOString(),
    }).eq('id', user.id);

    return json({ awarded: pts, total_points: newTotal, tier: newTier, business_name: org.name });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
