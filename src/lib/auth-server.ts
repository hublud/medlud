import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase';

export interface AuthResult {
  user: { id: string; email?: string | null } | null;
  role: string | null;
  token: string | null;
}

export async function getAuthenticatedUser(req: NextRequest | Request): Promise<AuthResult> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { user: null, role: null, token: null };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { user: null, role: null, token: null };
  }

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      return { user: null, role: null, token: null };
    }

    const client = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) {
      return { user: null, role: null, token: null };
    }

    const { data: profile } = await (supabaseAdmin as any)
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle();

    return {
      user: { id: data.user.id, email: data.user.email },
      role: profile?.role || null,
      token,
    };
  } catch {
    return { user: null, role: null, token: null };
  }
}
