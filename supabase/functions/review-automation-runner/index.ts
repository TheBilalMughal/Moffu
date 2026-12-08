import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { isReviewAutomationActive } from '../_shared/review-automation.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const MAX_DRAFTS_PER_CONNECTION_PER_RUN = 25;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const receivedSecret = req.headers.get('x-sync-secret') ?? '';
  const { data: secretRow } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', 'sync_reviews_secret')
    .maybeSingle();
  if (!secretRow?.value || !constantTimeEqual(receivedSecret, secretRow.value)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const { data: connections, error: connectionsError } = await supabase
    .from('google_connections')
    .select('id, user_id, auto_draft_schedule, auto_draft_timezone, review_automation_setup_completed_at')
    .eq('state', 'CONNECTED')
    .eq('auto_draft_enabled', true)
    .not('review_automation_setup_completed_at', 'is', null);
  if (connectionsError) {
    console.error('Could not load Auto Draft connections:', connectionsError);
    return json({ error: 'Could not load automation settings' }, 500);
  }

  let drafted = 0;
  let quotaDeferred = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const connection of connections ?? []) {
    if (!isReviewAutomationActive(connection.auto_draft_schedule, connection.auto_draft_timezone)) {
      skipped++;
      continue;
    }

    const { data: locations, error: locationsError } = await supabase
      .from('google_locations')
      .select('id')
      .eq('connection_id', connection.id)
      .eq('user_id', connection.user_id)
      .eq('is_selected', true);
    if (locationsError || !locations?.length) {
      if (locationsError) errors.push(`connection ${connection.id}: selected locations unavailable`);
      continue;
    }

    const { data: reviews, error: reviewsError } = await supabase
      .from('reviews')
      .select('id')
      .eq('user_id', connection.user_id)
      .eq('status', 'NEW')
      .in('location_id', locations.map((location) => location.id))
      .order('published_at', { ascending: true })
      .limit(MAX_DRAFTS_PER_CONNECTION_PER_RUN);
    if (reviewsError) {
      errors.push(`connection ${connection.id}: pending reviews unavailable`);
      continue;
    }

    for (const review of reviews ?? []) {
      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/ai-generate-draft`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-sync-secret': secretRow.value,
          },
          body: JSON.stringify({ review_id: review.id }),
        });
        const result = await response.json().catch(() => ({}));
        if (response.status === 429) {
          // The usage RPC did not consume usage when denied. Leave NEW so the
          // hourly worker can retry when the free weekly / paid monthly window resets.
          quotaDeferred++;
          break;
        }
        if (response.status === 409) continue;
        if (!response.ok) {
          await supabase.from('reviews')
            .update({ status: 'NEEDS_ATTENTION' })
            .eq('id', review.id)
            .eq('status', 'DRAFTING');
          errors.push(`review ${review.id}: ${String(result.error ?? 'draft failed').slice(0, 160)}`);
          continue;
        }
        drafted++;
      } catch (error) {
        await supabase.from('reviews')
          .update({ status: 'NEW' })
          .eq('id', review.id)
          .eq('status', 'DRAFTING');
        errors.push(`review ${review.id}: ${error instanceof Error ? error.message : 'request failed'}`);
      }
    }
  }

  console.log('review automation run completed', { drafted, quotaDeferred, skipped, errors: errors.length });
  return json({ drafted, quota_deferred: quotaDeferred, skipped, errors });
});
