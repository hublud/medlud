import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { resend } from '@/lib/resend';
import { resolveRequestAppUrl } from '@/lib/paystack-verify';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COOLDOWN_MS = 30_000;
const recentRequests = new Map<string, number>();

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getFromAddress(): string {
    const configured = process.env.RESEND_FROM_EMAIL?.trim();
    if (configured && !configured.toLowerCase().includes('resend.dev')) {
        return configured;
    }
    // medlud.com is verified in Resend with SPF/DKIM enabled
    return 'Medlud <noreply@medlud.com>';
}

function checkCooldown(key: string): boolean {
    const now = Date.now();
    // Prune expired entries occasionally
    if (recentRequests.size > 500) {
        for (const [k, ts] of recentRequests.entries()) {
            if (now - ts > COOLDOWN_MS) recentRequests.delete(k);
        }
    }
    const last = recentRequests.get(key);
    if (last && now - last < COOLDOWN_MS) {
        return false;
    }
    recentRequests.set(key, now);
    return true;
}

export async function POST(req: Request) {
    try {
        const body = await req.json().catch(() => ({}));
        const email = String(body?.email || '').trim().toLowerCase();

        if (!email || !EMAIL_RE.test(email)) {
            return NextResponse.json(
                { error: 'Please enter a valid email address.' },
                { status: 400 }
            );
        }

        if (!process.env.RESEND_API_KEY) {
            console.error('[forgot-password] RESEND_API_KEY is not configured');
            return NextResponse.json(
                { error: 'Email service is temporarily unavailable. Please try again later.' },
                { status: 500 }
            );
        }

        // Uniform per-email cooldown (prevents spam without leaking account existence)
        if (!checkCooldown(email)) {
            return NextResponse.json(
                { error: 'Please wait 30 seconds before requesting another reset link.' },
                { status: 429 }
            );
        }

        const appUrl = resolveRequestAppUrl(req);
        const redirectTo = `${appUrl}/reset-password`;

        // Generate a secure recovery token via Supabase Admin without using Supabase's spam-prone shared mailer
        const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
            type: 'recovery',
            email,
            options: { redirectTo },
        });

        if (linkError) {
            const msg = (linkError.message || '').toLowerCase();
            const code = (linkError as any)?.code || '';
            const isNotFound =
                linkError.status === 404 ||
                code === 'user_not_found' ||
                msg.includes('user not found') ||
                msg.includes('not registered') ||
                msg.includes('unable to find');

            if (isNotFound) {
                // Return generic success so attackers cannot enumerate registered emails
                return NextResponse.json({ success: true });
            }

            console.error('[forgot-password] generateLink failed:', linkError.message);
            return NextResponse.json(
                { error: 'Could not generate a password reset link right now. Please try again.' },
                { status: 500 }
            );
        }

        const hashedToken = linkData?.properties?.hashed_token;
        const rawActionLink = linkData?.properties?.action_link;

        // Build a direct first-party link on medlud.com (better inbox deliverability & immune to PKCE cross-device errors)
        const resetUrl = hashedToken
            ? `${appUrl}/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
            : rawActionLink;

        if (!resetUrl) {
            console.error('[forgot-password] Missing recovery token and action_link from generateLink');
            return NextResponse.json(
                { error: 'Could not generate a password reset link right now. Please try again.' },
                { status: 500 }
            );
        }

        // Personalize greeting safely if profile exists
        let firstName = '';
        const userId = linkData?.user?.id;
        if (userId) {
            const { data: profile } = await (supabaseAdmin as any)
                .from('profiles')
                .select('full_name, first_name')
                .eq('id', userId)
                .maybeSingle();
            const rawName = (profile?.first_name || profile?.full_name || '').trim();
            if (rawName) {
                firstName = rawName.split(/\s+/)[0];
            }
        }

        const safeGreeting = firstName ? `Hello ${escapeHtml(firstName)},` : 'Hello,';
        const textGreeting = firstName ? `Hello ${firstName},` : 'Hello,';
        const safeResetUrl = escapeHtml(resetUrl);
        const year = new Date().getFullYear();

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your Medlud password</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 560px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <tr>
            <td style="background-color: #1B8E5A; padding: 24px 28px;">
              <span style="color: #ffffff; font-size: 22px; font-weight: 700; letter-spacing: -0.02em;">Medlud</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px 28px; line-height: 1.6; font-size: 15px; color: #334155;">
              <h1 style="margin: 0 0 16px; font-size: 20px; font-weight: 700; color: #0f172a;">Reset your password</h1>
              <p style="margin: 0 0 16px;">${safeGreeting}</p>
              <p style="margin: 0 0 24px;">We received a request to reset the password for your Medlud account. Click the button below to choose a new password. This link expires in 1 hour.</p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
                <tr>
                  <td align="center" bgcolor="#1B8E5A" style="border-radius: 8px;">
                    <a href="${safeResetUrl}" target="_blank" style="display: inline-block; padding: 14px 28px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 0 0 8px; font-size: 13px; color: #64748b;">If the button does not work, copy and paste this link into your browser:</p>
              <p style="margin: 0 0 24px; font-size: 13px; word-break: break-all;">
                <a href="${safeResetUrl}" style="color: #1B8E5A; text-decoration: underline;">${safeResetUrl}</a>
              </p>
              <p style="margin: 0; font-size: 13px; color: #64748b;">If you did not request a password reset, you can safely ignore this email. Your current password will remain unchanged.</p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 28px; font-size: 12px; color: #64748b; text-align: center;">
              &copy; ${year} Medlud. All rights reserved.<br />
              Need help? Contact support@medlud.com.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const text = `${textGreeting}

We received a request to reset the password for your Medlud account.

Open the link below to choose a new password (this link expires in 1 hour):
${resetUrl}

If you did not request a password reset, you can safely ignore this email. Your current password will remain unchanged.

--
Medlud
support@medlud.com`;

        const configuredReplyTo = process.env.RESEND_REPLY_TO?.trim();
        const emailPayload: any = {
            from: getFromAddress(),
            to: email,
            subject: 'Reset your Medlud password',
            html,
            text,
            headers: {
                'X-Entity-Ref-ID': crypto.randomUUID(),
            },
        };
        // Avoid cross-domain @gmail.com Reply-To headers on password reset emails (triggers Gmail phishing warnings)
        if (configuredReplyTo && !configuredReplyTo.toLowerCase().endsWith('@gmail.com')) {
            emailPayload.replyTo = configuredReplyTo;
        }

        const { error: sendError } = await resend.emails.send(emailPayload);

        if (sendError) {
            console.error('[forgot-password] Resend send failed:', sendError);
            return NextResponse.json(
                { error: 'Could not send reset email right now. Please try again.' },
                { status: 500 }
            );
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error('[forgot-password] Unexpected error:', err?.message || err);
        return NextResponse.json(
            { error: 'An unexpected error occurred. Please try again.' },
            { status: 500 }
        );
    }
}
