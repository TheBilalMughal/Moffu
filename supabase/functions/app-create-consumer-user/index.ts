import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'No auth' }), { status: 401, headers: CORS });
  }

  // Verify caller is an authenticated platform admin
  const anonClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: userErr } = await anonClient.auth.getUser();
  if (userErr || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });
  }

  const serviceClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Check platform_members role
  const { data: member } = await serviceClient
    .from('platform_members')
    .select('role')
    .eq('user_id', user.id)
    .single();

  if (!member || !['owner', 'super_admin', 'admin'].includes(member.role)) {
    return new Response(JSON.stringify({ error: 'Insufficient permissions' }), { status: 403, headers: CORS });
  }

  const { display_name, email, password } = await req.json();
  if (!display_name?.trim() || !email?.trim() || !password) {
    return new Response(
      JSON.stringify({ error: 'display_name, email and password are required' }),
      { status: 400, headers: CORS },
    );
  }
  if (password.length < 6) {
    return new Response(
      JSON.stringify({ error: 'Password must be at least 6 characters' }),
      { status: 400, headers: CORS },
    );
  }

  // Create the auth user (email_confirm: true skips the confirmation email)
  // app_type: 'consumer' is required for the trg_handle_new_consumer_user trigger to fire
  const { data: created, error: createErr } = await serviceClient.auth.admin.createUser({
    email: email.trim(),
    password,
    user_metadata: {
      full_name: display_name.trim(),
      display_name: display_name.trim(),
      app_type: 'consumer',
    },
    email_confirm: true,
  });

  if (createErr) {
    return new Response(JSON.stringify({ error: createErr.message }), { status: 400, headers: CORS });
  }

  // Generate a unique referral code for this user
  const referralCode = 'MF' + crypto.randomUUID().replace(/-/g, '').substring(0, 8).toUpperCase();

  // Upsert consumer_users — trigger may have already inserted the row (with referral_code=''),
  // so we update it with the correct display_name and a proper referral code
  const { error: upsertErr } = await serviceClient.from('consumer_users').upsert({
    id: created.user.id,
    email: email.trim(),
    display_name: display_name.trim(),
    total_points: 0,
    tier: 'bronze',
    referral_code: referralCode,
  }, { onConflict: 'id' });

  if (upsertErr) {
    console.error('consumer_users upsert error:', upsertErr.message);
  }

  return new Response(
    JSON.stringify({ success: true, user_id: created.user.id }),
    { headers: { 'Content-Type': 'application/json', ...CORS } },
  );
});
