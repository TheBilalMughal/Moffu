import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export async function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}) {
  const { data, error } = await supabase.auth.signUp({
    email: params.email,
    password: params.password,
    options: {
      data: {
        display_name: params.name,
        phone: params.phone || null,
        app_type: 'consumer',
        provider: 'email',
      },
    },
  });
  return { data, error };
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { data, error };
}

export async function signInWithGoogle() {
  const redirectTo = AuthSession.makeRedirectUri({ scheme: 'moffu', path: 'auth/callback' });

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { access_type: 'offline', prompt: 'consent' },
    },
  });

  if (error || !data.url) return { error: error ?? new Error('No auth URL') };

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

  if (result.type === 'success') {
    const url = result.url;
    const params = new URLSearchParams(url.split('#')[1] ?? url.split('?')[1] ?? '');
    const accessToken  = params.get('access_token');
    const refreshToken = params.get('refresh_token');

    if (accessToken) {
      const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken ?? '',
      });

      // Tag as consumer user (Google doesn't pass raw_user_meta_data via trigger path)
      if (sessionData.user && !sessionError) {
        await supabase.auth.updateUser({
          data: { app_type: 'consumer', provider: 'google' },
        });
        // Ensure consumer_users row exists
        await supabase.from('consumer_users').upsert({
          id: sessionData.user.id,
          email: sessionData.user.email ?? '',
          display_name:
            sessionData.user.user_metadata?.full_name ??
            sessionData.user.user_metadata?.name ??
            sessionData.user.email?.split('@')[0] ?? '',
          avatar_url: sessionData.user.user_metadata?.avatar_url ?? null,
          auth_provider: 'google',
          referral_code: '',
        }, { onConflict: 'id', ignoreDuplicates: true });
      }

      return { error: sessionError };
    }
  }

  return { error: result.type === 'cancel' ? null : new Error('Auth cancelled') };
}

export async function signOut() {
  await supabase.auth.signOut();
}
