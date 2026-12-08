import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { isReviewAutomationActive } from '../_shared/review-automation.ts';

async function checkAndRecordUsage(
  supabase: SupabaseClient,
  userId: string,
  eventType: 'ai_draft' | 'published_reply',
  reviewId: string,
): Promise<{ allowed: boolean; used: number; limit: number | null }> {
  const { data, error } = await supabase.rpc('reserve_plan_usage', {
    p_user_id: userId,
    p_event_type: eventType,
    p_review_id: reviewId,
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return { allowed: false, used: 0, limit: 0 };
  const result = row as { allowed: boolean; used: number; limit_value: number | null };
  return { allowed: result.allowed, used: Number(result.used ?? 0), limit: result.limit_value };
}

const GOOGLE_CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID')!;
const GOOGLE_CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET')!;
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
};

function constantTimeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

async function refreshAccessToken(refreshToken: string): Promise<string | null> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.access_token ?? null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS });
  }

  let automationReviewId: string | null = null;
  try {
    const authHeader = req.headers.get('Authorization');
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    let userId: string | null = null;
    if (authHeader) {
      const { data: { user }, error: userError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
      if (userError || !user) return json({ error: 'Unauthorized' }, 401);
      userId = user.id;
    }
    const receivedSecret = req.headers.get('x-sync-secret') ?? '';
    let isInternalAutomation = false;
    if (receivedSecret) {
      const { data: secretRow } = await supabase.from('platform_settings')
        .select('value').eq('key', 'sync_reviews_secret').maybeSingle();
      isInternalAutomation = !!secretRow?.value && constantTimeEqual(receivedSecret, secretRow.value);
    }
    if (!userId && !isInternalAutomation) return json({ error: 'Unauthorized' }, 401);

    const { review_id, reply_text, automation: requestedAutomation } = await req.json();
    if (!review_id) return json({ error: 'Missing review_id' }, 400);
    const isAutomation = isInternalAutomation || requestedAutomation === true;

    // Get review + location + connection
    let reviewQuery = supabase
      .from('reviews')
      .select('id, user_id, google_review_id, status, reply_draft, location_id, google_locations(id, google_location_name, connection_id, is_selected)')
      .eq('id', review_id);
    if (userId) reviewQuery = reviewQuery.eq('user_id', userId);
    const { data: review } = await reviewQuery.maybeSingle();

    if (!review) return json({ error: 'Review not found' }, 404);
    userId = review.user_id;

    const location = review.google_locations as { id: string; google_location_name: string; connection_id: string; is_selected: boolean } | null;
    if (!location) return json({ error: 'Location not found' }, 400);

    let finalReplyText = typeof reply_text === 'string' ? reply_text.trim() : '';
    if (isAutomation) {
      if (review.status !== 'DRAFT_READY' || !review.reply_draft?.trim()) {
        return json({ error: 'Only saved Draft Ready replies can be auto-published' }, 409);
      }
      if (!location.is_selected) return json({ error: 'Location is not active' }, 403);
      const { data: connection } = await supabase.from('google_connections')
        .select('state, auto_publish_enabled, auto_publish_schedule, auto_draft_timezone, review_automation_setup_completed_at')
        .eq('id', location.connection_id)
        .eq('user_id', userId)
        .maybeSingle();
      if (!connection || connection.state !== 'CONNECTED' || !connection.auto_publish_enabled || !connection.review_automation_setup_completed_at ||
          !isReviewAutomationActive(connection.auto_publish_schedule, connection.auto_draft_timezone)) {
        return json({ error: 'Auto Publish is disabled or outside its schedule' }, 403);
      }
      finalReplyText = review.reply_draft.trim();
      const { data: claimed } = await supabase.from('reviews')
        .update({ status: 'PUBLISHING' })
        .eq('id', review_id)
        .eq('user_id', userId)
        .eq('status', 'DRAFT_READY')
        .select('id')
        .maybeSingle();
      if (!claimed) return json({ error: 'Reply is already being published' }, 409);
      automationReviewId = review_id;
    } else {
      if (!finalReplyText) return json({ error: 'Missing reply_text' }, 400);

      // Manual publishing remains user-triggered and supports the existing inbox states.
      const publishableStatuses = ['AWAITING_APPROVAL', 'NEEDS_APPROVAL', 'DRAFT', 'DRAFT_READY', 'PUBLISH_FAILED', 'NEW', 'PUBLISHING'];
      if (!publishableStatuses.includes(review.status)) {
        return json({ error: `Cannot publish from status: ${review.status}` }, 400);
      }
    }

    // Get tokens
    const { data: tokenRow } = await supabase
      .from('google_connection_tokens')
      .select('access_token, refresh_token')
      .eq('connection_id', location.connection_id)
      .single();

    if (!tokenRow) {
      if (isAutomation) await supabase.from('reviews').update({ status: 'DRAFT_READY' }).eq('id', review_id).eq('status', 'PUBLISHING');
      automationReviewId = null;
      return json({ error: 'No tokens' }, 400);
    }

    // Get connection for expiry
    const { data: conn } = await supabase
      .from('google_connections')
      .select('token_expiry')
      .eq('id', location.connection_id)
      .single();

    let accessToken = tokenRow.access_token;
    const expiry = conn?.token_expiry ? new Date(conn.token_expiry) : null;
    if (!expiry || expiry < new Date(Date.now() + 60_000)) {
      const newToken = await refreshAccessToken(tokenRow.refresh_token);
      if (!newToken) {
        if (isAutomation) await supabase.from('reviews').update({ status: 'DRAFT_READY' }).eq('id', review_id).eq('status', 'PUBLISHING');
        automationReviewId = null;
        return json({ error: 'Token refresh failed' }, 400);
      }
      accessToken = newToken;
      await supabase.from('google_connection_tokens').update({ access_token: newToken, updated_at: new Date().toISOString() }).eq('connection_id', location.connection_id);
    }

    // Reserve usage only after the Google connection/token is ready.
    const limitCheck = await checkAndRecordUsage(supabase, userId, 'published_reply', review_id);
    if (!limitCheck.allowed) {
      if (isAutomation) {
        await supabase.from('reviews').update({ status: 'DRAFT_READY' }).eq('id', review_id).eq('status', 'PUBLISHING');
        automationReviewId = null;
      }
      return json({
        error: 'Published reply limit reached for this period',
        used: limitCheck.used,
        limit: limitCheck.limit,
      }, 429);
    }

    // Mark as PUBLISHING
    if (!isAutomation) await supabase.from('reviews').update({ status: 'PUBLISHING' }).eq('id', review_id);

    // Publish reply to Google
    const publishRes = await fetch(
      `https://mybusiness.googleapis.com/v4/${location.google_location_name}/reviews/${review.google_review_id}/reply`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ comment: finalReplyText }),
      }
    );

    if (!publishRes.ok) {
      const errText = await publishRes.text();
      console.error('Google publish failed:', publishRes.status, errText);
      await supabase.from('reviews').update({ status: 'PUBLISH_FAILED' }).eq('id', review_id).eq('user_id', userId);
      automationReviewId = null;
      return json({ error: `Google publish failed (${publishRes.status}): ${errText.substring(0, 200)}` }, 502);
    }

    const now = new Date().toISOString();
    await Promise.all([
      supabase.from('reviews').update({
        status: 'PUBLISHED',
        reply_text: finalReplyText,
        reply_published_at: now,
        reply_draft: null,
      }).eq('id', review_id).eq('user_id', userId),
    ]);
    automationReviewId = null;

    return json({ success: true });
  } catch (err) {
    console.error('google-publish-reply error:', err);
    if (automationReviewId) {
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
      await supabase.from('reviews').update({ status: 'DRAFT_READY' }).eq('id', automationReviewId).eq('status', 'PUBLISHING');
    }
    return json({ error: 'Internal error' }, 500);
  }
});
