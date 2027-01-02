import { supabaseAdmin } from '@/lib/supabase';

export type NotificationCategory =
  | 'APPOINTMENT'
  | 'TELEMEDICINE'
  | 'PRESCRIPTION'
  | 'PAYMENT'
  | 'REFERRAL'
  | 'SYSTEM';

export async function createUserNotificationAdmin(params: {
  userId: string;
  title: string;
  message: string;
  type?: NotificationCategory | string;
  actionUrl?: string | null;
}): Promise<boolean> {
  if (!params.userId) return false;
  try {
    const { error } = await (supabaseAdmin as any)
      .from('user_notifications')
      .insert({
        user_id: params.userId,
        title: params.title,
        message: params.message,
        type: params.type || 'SYSTEM',
        action_url: params.actionUrl || null,
        is_read: false,
      });

    if (error) {
      console.warn('[user_notifications] Insert warning:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[user_notifications] Unexpected error:', err);
    return false;
  }
}
