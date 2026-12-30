import { NextResponse } from 'next/server';
import { resend } from '@/lib/resend';

export async function POST(req: Request) {
    try {
        const {
            patientEmail,
            doctorName,
            recipientEmail,
            senderName,
            consultationId,
            messageSnippet,
        } = await req.json();

        const toEmail = recipientEmail || patientEmail;
        if (!toEmail) {
            return NextResponse.json({ error: 'Recipient email is required' }, { status: 400 });
        }

        const displaySender = senderName || (doctorName ? `Dr. ${doctorName.replace(/^Dr\.?\s*/i, '')}` : 'Your care team');
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://medlud.com').replace(/\/$/, '');
        const sessionUrl = `${appUrl}/dashboard/telemedicine/session/${consultationId}`;

        const { data, error } = await resend.emails.send({
            from: 'Medlud Notifications <noreply@medlud.com>',
            to: toEmail,
            subject: `New message from ${displaySender}`,
            html: `
                <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                    <h2 style="color: #059669;">Hello from Medlud,</h2>
                    <p style="font-size: 16px; color: #334155;">
                        <strong>${displaySender}</strong> has just sent a new message in your consultation.
                    </p>
                    ${messageSnippet ? `<blockquote style="background: #f1f5f9; padding: 15px; border-left: 4px solid #059669; color: #475569; font-style: italic; margin: 20px 0;">"${messageSnippet}"</blockquote>` : ''}
                    <div style="margin: 30px 0;">
                        <a href="${sessionUrl}" style="background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
                            View Message &amp; Reply
                        </a>
                    </div>
                    <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 30px 0;" />
                    <p style="font-size: 12px; color: #94a3b8; text-align: center;">
                        Medlud - Your Health, Our Priority.<br />
                        If the button above doesn't work, copy and paste this link into your browser:<br />
                        <a href="${sessionUrl}" style="color: #059669;">${sessionUrl}</a>
                    </p>
                </div>
            `,
        });

        if (error) {
            console.error('Resend email error:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, id: data?.id });

    } catch (error: any) {
        console.error('Email notification error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
