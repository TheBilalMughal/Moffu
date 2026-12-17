import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { moffuEmailLogo } from '../_shared/email-brand.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, paddle-signature',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

// Paddle Billing webhook signature verification (h1=HMAC-SHA256)
async function verifyPaddleSignature(body: string, header: string | null, secret: string): Promise<boolean> {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(';').map(p => p.split('=')));
  const ts = parts['ts'];
  const h1 = parts['h1'];
  if (!ts || !h1) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = await crypto.subtle.sign('HMAC', key, encoder.encode(`${ts}:${body}`));
  const computed = Array.from(new Uint8Array(signed)).map(b => b.toString(16).padStart(2, '0')).join('');
  return computed === h1;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const webhookSecret = Deno.env.get('PADDLE_WEBHOOK_SECRET');
  if (!webhookSecret) {
    console.error('PADDLE_WEBHOOK_SECRET not set');
    return json({ error: 'Server misconfiguration' }, 500);
  }

  const rawBody = await req.text();
  const signatureHeader = req.headers.get('paddle-signature');

  const valid = await verifyPaddleSignature(rawBody, signatureHeader, webhookSecret);
  if (!valid) {
    console.error('Invalid Paddle signature');
    return json({ error: 'Invalid signature' }, 401);
  }

  let event: { event_id?: string; event_type: string; data: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { event_type, data } = event;
  console.log('Paddle event:', event_type, data?.id);

  try {
    switch (event_type) {
      case 'subscription.created':
      case 'subscription.updated':
      case 'subscription.activated': {
        await handleSubscriptionUpsert(supabase, data);
        break;
      }
      case 'subscription.canceled': {
        await handleSubscriptionCanceled(supabase, data);
        break;
      }
      case 'subscription.paused': {
        await handleSubscriptionPaused(supabase, data);
        break;
      }
      case 'transaction.completed': {
        await handleTransactionCompleted(supabase, data);
        break;
      }
      case 'transaction.payment_failed': {
        if (!event.event_id) return json({ error: 'Missing Paddle event_id' }, 400);
        await handlePaymentFailed(supabase, data, event.event_id);
        break;
      }
      default:
        console.log('Unhandled Paddle event:', event_type);
    }
  } catch (err) {
    console.error('Error handling Paddle event:', event_type, err);
    return json({ error: 'Handler error' }, 500);
  }

  return json({ received: true });
});

async function getPaddlePriceInfo(priceId: string) {
  // Look up plan_id and billing_interval from paddle_price_id
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const { data } = await supabase
    .from('plan_prices')
    .select('plan_id, billing_interval')
    .eq('paddle_price_id', priceId)
    .maybeSingle();
  return data;
}

async function handleSubscriptionUpsert(supabase: ReturnType<typeof createClient>, data: Record<string, unknown>) {
  const paddleSubId = data.id as string;
  const customerId = (data.customer_id as string) ?? null;
  const status = mapStatus(data.status as string);
  const customData = (data.custom_data as Record<string, string> | null) ?? {};
  const userId = customData.user_id;

  if (!userId) {
    console.error('No user_id in custom_data for subscription', paddleSubId);
    return;
  }

  // A past-due/canceled Paddle event must not undo our payment-failure downgrade to Free.
  const { data: existing } = await supabase
    .from('subscriptions')
    .select('payment_failure_count, plans(slug)')
    .eq('user_id', userId)
    .maybeSingle();
  const existingPlan = Array.isArray(existing?.plans) ? existing.plans[0] : existing?.plans;
  if (
    existingPlan?.slug === 'free' &&
    (existing?.payment_failure_count ?? 0) >= 3 &&
    !['active', 'trialing'].includes(status)
  ) {
    console.log('Keeping payment-failure Free fallback for non-active Paddle update', paddleSubId, status);
    return;
  }

  // Get price from first item
  const items = (data.items as Array<{ price: { id: string } }>) ?? [];
  const priceId = items[0]?.price?.id;
  const priceInfo = priceId ? await getPaddlePriceInfo(priceId) : null;

  const scheduledChange = data.scheduled_change as { action: string } | null;
  const cancelAtPeriodEnd = scheduledChange?.action === 'cancel';

  const currentPeriodStart = (data.current_billing_period as { starts_at: string } | null)?.starts_at ?? new Date().toISOString();
  const currentPeriodEnd = (data.current_billing_period as { ends_at: string } | null)?.ends_at ?? new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString();
  const trialEndsAt = (data.trial_dates as { ends_at?: string } | null)?.ends_at ?? null;

  const updatePayload: Record<string, unknown> = {
    paddle_subscription_id: paddleSubId,
    paddle_customer_id: customerId,
    status,
    cancel_at_period_end: cancelAtPeriodEnd,
    current_period_start: currentPeriodStart,
    current_period_end: currentPeriodEnd,
    trial_ends_at: trialEndsAt,
    updated_at: new Date().toISOString(),
  };

  if (priceInfo) {
    updatePayload.plan_id = priceInfo.plan_id;
    updatePayload.billing_interval = priceInfo.billing_interval;
  }

  const { error } = await supabase
    .from('subscriptions')
    .upsert({ user_id: userId, ...updatePayload }, { onConflict: 'user_id' });

  if (error) console.error('Error upserting subscription:', error);
}

async function handleSubscriptionCanceled(supabase: ReturnType<typeof createClient>, data: Record<string, unknown>) {
  const paddleSubId = data.id as string;
  const { data: existing } = await supabase
    .from('subscriptions')
    .select('payment_failure_count, plans(slug)')
    .eq('paddle_subscription_id', paddleSubId)
    .maybeSingle();
  const existingPlan = Array.isArray(existing?.plans) ? existing.plans[0] : existing?.plans;
  if (existingPlan?.slug === 'free' && (existing?.payment_failure_count ?? 0) >= 3) return;
  const { error } = await supabase
    .from('subscriptions')
    .update({ status: 'canceled', updated_at: new Date().toISOString() })
    .eq('paddle_subscription_id', paddleSubId);
  if (error) console.error('Error canceling subscription:', error);
}

async function handleSubscriptionPaused(supabase: ReturnType<typeof createClient>, data: Record<string, unknown>) {
  const paddleSubId = data.id as string;
  const { data: existing } = await supabase
    .from('subscriptions')
    .select('payment_failure_count, plans(slug)')
    .eq('paddle_subscription_id', paddleSubId)
    .maybeSingle();
  const existingPlan = Array.isArray(existing?.plans) ? existing.plans[0] : existing?.plans;
  if (existingPlan?.slug === 'free' && (existing?.payment_failure_count ?? 0) >= 3) return;
  const { error } = await supabase
    .from('subscriptions')
    .update({ status: 'paused', updated_at: new Date().toISOString() })
    .eq('paddle_subscription_id', paddleSubId);
  if (error) console.error('Error pausing subscription:', error);
}

async function handleTransactionCompleted(supabase: ReturnType<typeof createClient>, data: Record<string, unknown>) {
  const transactionId = data.id as string;
  const customerId = (data.customer_id as string) ?? null;
  const customData = (data.custom_data as Record<string, string> | null) ?? {};
  const userId = customData.user_id;
  if (!userId) return;

  // Update subscription
  await supabase
    .from('subscriptions')
    .update({ paddle_transaction_id: transactionId, paddle_customer_id: customerId, payment_failure_count: 0 })
    .eq('user_id', userId);

  // Parse amounts from details.totals (Paddle sends cents as integer strings)
  const details = (data.details as Record<string, unknown> | null) ?? {};
  const totals = (details.totals as Record<string, unknown> | null) ?? {};
  const subtotalCents = parseInt((totals.subtotal as string) ?? '0', 10) || 0;
  const discountCents = parseInt((totals.discount as string) ?? '0', 10) || 0;
  const amountCents = parseInt((totals.grand_total as string) ?? '0', 10) || 0;
  const currency = (data.currency_code as string) ?? 'USD';

  // Get plan name, billing interval, and discount code from items/discount
  const items = (data.items as Array<{ price?: { id?: string }; product?: { name?: string } }>) ?? [];
  const priceId = items[0]?.price?.id;
  const productName = items[0]?.product?.name ?? null;
  const priceInfo = priceId ? await getPaddlePriceInfo(priceId) : null;
  const discountCode = (data.discount as { code?: string } | null)?.code ?? null;
  const paddleSubId = data.subscription_id as string | undefined;

  // A successful recovery payment restores the paid plan after a Free fallback.
  if (paddleSubId && priceInfo) {
    const { error: recoveryError } = await supabase
      .from('subscriptions')
      .update({
        plan_id: priceInfo.plan_id,
        billing_interval: priceInfo.billing_interval,
        status: 'active',
        cancel_at_period_end: false,
        payment_failure_count: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('paddle_subscription_id', paddleSubId);
    if (recoveryError) console.error('Error restoring paid plan after successful payment:', recoveryError);
  }

  // Store transaction record
  await supabase.from('paddle_transactions').upsert({
    user_id: userId,
    paddle_transaction_id: transactionId,
    paddle_subscription_id: paddleSubId ?? null,
    plan_name: productName,
    billing_interval: priceInfo?.billing_interval ?? null,
    amount_cents: amountCents,
    currency,
    status: 'completed',
  }, { onConflict: 'paddle_transaction_id' });

  // Send receipt email
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', userId)
    .maybeSingle();
  const { data: { user: authUser } } = await supabase.auth.admin.getUserById(userId);
  const email = authUser?.email;
  if (email) {
    const name = profile?.display_name ?? null;
    const webUrl = Deno.env.get('WEB_URL') ?? 'https://moffu.pro';
    const billingInterval = priceInfo?.billing_interval ?? null;
    await sendEmail(
      email,
      `Your Moffu receipt — ${productName ?? 'Subscription'}`,
      receiptEmailHtml({ name, transactionId, planName: productName, billingInterval, subtotalCents, discountCents, amountCents, discountCode, currency, webUrl }),
    );
  }
}

async function handlePaymentFailed(supabase: ReturnType<typeof createClient>, data: Record<string, unknown>, eventId: string) {
  const customData = (data.custom_data as Record<string, string> | null) ?? {};
  let userId = customData.user_id;
  const paddleSubId = data.subscription_id as string | undefined;
  if (!userId && paddleSubId) {
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('user_id')
      .eq('paddle_subscription_id', paddleSubId)
      .maybeSingle();
    userId = sub?.user_id;
  }
  if (!userId) {
    console.error('Could not resolve user for Paddle payment_failed event', eventId);
    return;
  }

  const { data: decisions, error: decisionError } = await supabase.rpc('register_paddle_payment_failure', {
    p_event_id: eventId,
    p_user_id: userId,
  });
  if (decisionError) throw decisionError;
  const decision = Array.isArray(decisions) ? decisions[0] : decisions;
  if (!decision || !['notify_first_failure', 'notify_second_failure', 'downgraded_to_free'].includes(decision.decision)) {
    console.log('Payment failure notification suppressed:', eventId, decision?.decision ?? 'no decision');
    return;
  }

  // Get owner email
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', userId)
    .maybeSingle();

  const { data: { user: authUser } } = await supabase.auth.admin.getUserById(userId);
  const email = authUser?.email;
  const name = profile?.display_name ?? null;

  if (!email) return;

  if (decision.decision === 'downgraded_to_free') {
    await sendEmail(email, 'Your Moffu plan has moved to Free', downgradedToFreeEmailHtml(name));
  } else if (decision.decision === 'notify_second_failure') {
    await sendEmail(email, 'Second payment attempt failed — action needed', paymentFailedEmailHtml(name, 2));
  } else {
    await sendEmail(email, 'Payment failed — please update your billing details', paymentFailedEmailHtml(name, 1));
  }
}

async function sendEmail(to: string, subject: string, html: string) {
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!resendKey) { console.error('RESEND_API_KEY not set'); return; }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Moffu <notifications@moffu.pro>', to: [to], subject, html }),
  });
  if (!res.ok) console.error('Resend error:', await res.text());
}

function emailWrapper(content: string) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;padding:32px 16px;">
  <tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
      <tr><td style="padding-bottom:24px;">${moffuEmailLogo(120)}</td></tr>
      <tr><td style="background:#ffffff;padding:0 0 24px;">
        ${content}
      </td></tr>
      <tr><td style="padding-top:24px;text-align:center;">
        <p style="margin:0;font-size:11px;color:#D1D5DB;">Powered by <a href="https://moffu.pro" style="color:#9CA3AF;text-decoration:none;">Moffu</a></p>
      </td></tr>
    </table>
  </td></tr>
</table></body></html>`;
}

const PLAN_URL = 'https://app.moffu.pro/plan';

function paymentFailedEmailHtml(name: string | null, attempt: 1 | 2) {
  const greeting = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  const isSecondAttempt = attempt === 2;
  return emailWrapper(`
    <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#9CA3AF;text-transform:uppercase;letter-spacing:0.08em;">Billing alert</p>
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#111827;">${isSecondAttempt ? 'Second payment attempt failed' : 'Payment failed'}</h1>
    <p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">
      ${greeting}<br/>
      ${isSecondAttempt
        ? 'We still could not process your subscription payment. Please update your payment details now to avoid moving to the Free plan after the next failed attempt.'
        : 'We were unable to process your latest subscription payment. Please review your plan and update your payment details before the next attempt.'}
    </p>
    <a href="${PLAN_URL}" style="display:inline-block;background:#0D4C3C;color:#ffffff;font-size:14px;font-weight:600;padding:14px 28px;text-decoration:none;margin-bottom:24px;">
      Manage your plan
    </a>
    <p style="margin:0;font-size:12px;color:#9CA3AF;line-height:1.5;">
      After three unsuccessful payment attempts, your subscription will move to the Free plan. Your account and data will remain available. Contact <a href="mailto:support@moffu.pro" style="color:#0D4C3C;">support@moffu.pro</a> if you need help.
    </p>
  `);
}

function downgradedToFreeEmailHtml(name: string | null) {
  const greeting = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  return emailWrapper(`
    <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#9CA3AF;text-transform:uppercase;letter-spacing:0.08em;">Plan update</p>
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#111827;">Your Moffu plan is now Free</h1>
    <p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">
      ${greeting}<br/>
      We couldn't collect payment after multiple attempts, so we moved your subscription to the Free plan. Your account, workspace, and data remain accessible; paid-plan limits and features are no longer active.
    </p>
    <a href="${PLAN_URL}" style="display:inline-block;background:#0D4C3C;color:#ffffff;font-size:14px;font-weight:600;padding:14px 28px;text-decoration:none;margin-bottom:24px;">
      View plans
    </a>
    <p style="margin:0;font-size:12px;color:#9CA3AF;line-height:1.5;">
      Your data is retained. You can choose a plan whenever you're ready. Contact <a href="mailto:support@moffu.pro" style="color:#0D4C3C;">support@moffu.pro</a> if you need assistance.
    </p>
  `);
}

function receiptEmailHtml({ name, transactionId, planName, billingInterval, subtotalCents, discountCents, amountCents, discountCode, currency, webUrl }: {
  name: string | null;
  transactionId: string;
  planName: string | null;
  billingInterval: string | null;
  subtotalCents: number;
  discountCents: number;
  amountCents: number;
  discountCode: string | null;
  currency: string;
  webUrl: string;
}) {
  const greeting = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  const fmtCents = (c: number) => `$${(c / 100).toFixed(2)}`;
  const shortId = transactionId.replace('txn_', '').slice(0, 12).toUpperCase();
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const intervalLabel = billingInterval === 'annual' ? 'Annual' : 'Monthly';
  const plan = planName ?? 'Moffu Plan';
  const hasDiscount = discountCents > 0;
  const billingPortalUrl = `${webUrl.replace('https://moffu.pro', 'https://app.moffu.pro')}/billing`;

  const discountRow = hasDiscount ? `
              <tr>
                <td style="padding:12px 16px;font-size:14px;color:#059669;font-weight:600;background:#ECFDF5;border-bottom:1px solid #D1FAE5;">
                  ${discountCode ? `Promo code: ${discountCode}` : 'Discount applied'}
                </td>
                <td style="padding:12px 16px;font-size:14px;color:#059669;font-weight:700;text-align:right;background:#ECFDF5;border-bottom:1px solid #D1FAE5;">-${fmtCents(discountCents)}</td>
              </tr>` : '';

  const subtotalRow = hasDiscount ? `
              <tr>
                <td style="padding:14px 16px;font-size:14px;color:#111827;font-weight:600;border-bottom:1px solid #F3F4F6;">
                  ${plan}<br/><span style="font-size:12px;font-weight:400;color:#9CA3AF;">${intervalLabel} subscription</span>
                </td>
                <td style="padding:14px 16px;font-size:14px;color:#9CA3AF;font-weight:600;text-align:right;text-decoration:line-through;border-bottom:1px solid #F3F4F6;">${fmtCents(subtotalCents)}</td>
              </tr>` : `
              <tr>
                <td style="padding:14px 16px;font-size:14px;color:#111827;font-weight:600;border-bottom:1px solid #F3F4F6;">
                  ${plan}<br/><span style="font-size:12px;font-weight:400;color:#9CA3AF;">${intervalLabel} subscription</span>
                </td>
                <td style="padding:14px 16px;font-size:14px;color:#111827;font-weight:600;text-align:right;border-bottom:1px solid #F3F4F6;">${fmtCents(amountCents)}</td>
              </tr>`;

  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#F4F1FF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1FF;padding:40px 16px;">
  <tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">

      <!-- Logo -->
      <tr><td style="padding-bottom:24px;">${moffuEmailLogo(120)}</td></tr>

      <!-- Card -->
      <tr><td style="background:#ffffff;border-top:1px solid #E5E7EB;border-bottom:1px solid #E5E7EB;">

        <!-- Purple header -->
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="background:#ffffff;padding:24px 36px;border-bottom:1px solid #E5E7EB;">
            <p style="margin:0 0 2px;font-size:11px;font-weight:600;color:#6C55E8;text-transform:uppercase;letter-spacing:0.08em;">Payment confirmed</p>
            <h1 style="margin:0;font-size:24px;font-weight:800;color:#111827;letter-spacing:-0.02em;">Thank you!</h1>
            <p style="margin:6px 0 0;font-size:14px;color:#6B7280;">${greeting.replace(',', '')} Your ${plan} subscription is now active.</p>
          </td></tr>
        </table>

        <!-- Body -->
        <table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 36px;">

          <!-- Greeting -->
          <tr><td style="padding-bottom:20px;">
            <p style="margin:0;font-size:14px;color:#374151;line-height:1.6;">${greeting}<br/>
            We've received your payment. Here's a summary of your purchase.</p>
          </td></tr>

          <!-- Receipt table -->
          <tr><td style="padding-bottom:20px;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-top:1px solid #E5E7EB;border-bottom:1px solid #E5E7EB;">
              <tr>
                <td style="padding:10px 16px;font-size:11px;font-weight:600;color:#9CA3AF;text-transform:uppercase;letter-spacing:0.06em;border-bottom:1px solid #E5E7EB;">Description</td>
                <td style="padding:10px 16px;font-size:11px;font-weight:600;color:#9CA3AF;text-transform:uppercase;letter-spacing:0.06em;text-align:right;border-bottom:1px solid #E5E7EB;">Amount</td>
              </tr>
              ${subtotalRow}
              ${discountRow}
              <tr>
                <td style="padding:14px 16px;font-size:15px;font-weight:700;color:#111827;background:#F9FAFB;">Total</td>
                <td style="padding:14px 16px;font-size:15px;font-weight:800;color:#111827;text-align:right;background:#F9FAFB;">${fmtCents(amountCents)} ${currency}</td>
              </tr>
            </table>
          </td></tr>

          <!-- Meta row -->
          <tr><td style="padding-bottom:24px;">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="padding:6px 0;font-size:12px;color:#9CA3AF;border-bottom:1px solid #F3F4F6;">Transaction ID</td>
                <td style="padding:6px 0;font-size:12px;color:#374151;font-weight:600;text-align:right;font-family:monospace;border-bottom:1px solid #F3F4F6;">${shortId}</td>
              </tr>
              <tr>
                <td style="padding:6px 0;font-size:12px;color:#9CA3AF;border-bottom:1px solid #F3F4F6;">Date</td>
                <td style="padding:6px 0;font-size:12px;color:#374151;text-align:right;border-bottom:1px solid #F3F4F6;">${dateStr}</td>
              </tr>
              <tr>
                <td style="padding:6px 0;font-size:12px;color:#9CA3AF;">Status</td>
                <td style="padding:6px 0;text-align:right;">
                  <span style="display:inline-block;color:#059669;font-size:12px;font-weight:700;">Paid</span>
                </td>
              </tr>
            </table>
          </td></tr>

          <!-- CTA -->
          <tr><td style="padding-bottom:24px;">
            <a href="${billingPortalUrl}" style="display:block;background:#6C55E8;color:#ffffff;font-size:14px;font-weight:600;padding:14px;text-decoration:none;text-align:center;">
              View billing &amp; receipts
            </a>
          </td></tr>

          <!-- Footer note -->
          <tr><td>
            <p style="margin:0;font-size:12px;color:#9CA3AF;line-height:1.6;">
              Questions about your bill? Contact us at <a href="mailto:billing@moffu.pro" style="color:#6C55E8;text-decoration:none;">billing@moffu.pro</a>
            </p>
          </td></tr>

        </table>
      </td></tr>

      <!-- Bottom -->
      <tr><td style="padding-top:20px;text-align:center;">
        <p style="margin:0;font-size:11px;color:#9CA3AF;">© ${new Date().getFullYear()} Moffu · <a href="https://moffu.pro" style="color:#9CA3AF;text-decoration:none;">moffu.pro</a></p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body></html>`;
}

function mapStatus(paddleStatus: string): string {
  const map: Record<string, string> = {
    active: 'active',
    trialing: 'trialing',
    past_due: 'past_due',
    canceled: 'canceled',
    paused: 'paused',
  };
  return map[paddleStatus] ?? 'active';
}
