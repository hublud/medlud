'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
    Lock,
    Eye,
    EyeOff,
    CheckCircle2,
    AlertCircle,
    Loader2,
    ArrowRight,
    ChevronLeft,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

function ResetPasswordForm() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const tokenHash = searchParams.get('token_hash');
    const linkType = searchParams.get('type');
    const code = searchParams.get('code');

    const [ready, setReady] = useState(false);
    const [hasValidLink, setHasValidLink] = useState(false);
    const [sessionEstablished, setSessionEstablished] = useState(false);
    const [linkError, setLinkError] = useState('');

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState('');
    const [success, setSuccess] = useState(false);

    const initRef = useRef(false);

    useEffect(() => {
        if (initRef.current) return;
        initRef.current = true;

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'PASSWORD_RECOVERY') {
                setSessionEstablished(true);
                setHasValidLink(true);
                setReady(true);
            }
        });

        const init = async () => {
            try {
                // 1. Direct Medlud token_hash link: DO NOT consume on mount so email security
                //    scanners prefetching the URL cannot invalidate the one-time token.
                if (tokenHash && (!linkType || linkType === 'recovery')) {
                    setHasValidLink(true);
                    setReady(true);
                    return;
                }

                // 2. Legacy PKCE ?code=... recovery link
                if (code) {
                    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
                    if (error || !data?.session) {
                        setLinkError(
                            error?.message ||
                                'This password reset link has expired or was already used.'
                        );
                        setHasValidLink(false);
                    } else {
                        setSessionEstablished(true);
                        setHasValidLink(true);
                    }
                    setReady(true);
                    return;
                }

                // 3. Implicit hash fragment (#access_token=...&type=recovery) or existing session
                const hash = typeof window !== 'undefined' ? window.location.hash : '';
                if (hash.includes('error_description=')) {
                    const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
                    setLinkError(
                        hashParams.get('error_description')?.replace(/\+/g, ' ') ||
                            'This password reset link is invalid or has expired.'
                    );
                    setHasValidLink(false);
                    setReady(true);
                    return;
                }

                if (hash.includes('access_token=') && hash.includes('refresh_token=')) {
                    const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
                    const access_token = hashParams.get('access_token') || '';
                    const refresh_token = hashParams.get('refresh_token') || '';
                    const { data, error } = await supabase.auth.setSession({
                        access_token,
                        refresh_token,
                    });
                    if (!error && data?.session) {
                        setSessionEstablished(true);
                        setHasValidLink(true);
                        setReady(true);
                        return;
                    }
                }

                const { data: { session } } = await supabase.auth.getSession();
                if (session) {
                    setSessionEstablished(true);
                    setHasValidLink(true);
                } else {
                    setLinkError('No valid password reset token was found. Please request a new reset link.');
                    setHasValidLink(false);
                }
            } catch (err: any) {
                setLinkError(err?.message || 'Unable to verify your reset link.');
                setHasValidLink(false);
            } finally {
                setReady(true);
            }
        };

        init();

        return () => {
            subscription.unsubscribe();
        };
    }, [tokenHash, linkType, code]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError('');

        if (password.length < 8) {
            setFormError('Password must be at least 8 characters long.');
            return;
        }
        if (password !== confirmPassword) {
            setFormError('Passwords do not match.');
            return;
        }

        setSubmitting(true);
        try {
            // Only verify token_hash once (on the first submit attempt) so retries after e.g.
            // "password must be different" don't fail on an already-consumed token.
            if (!sessionEstablished && tokenHash) {
                const { error: verifyError } = await supabase.auth.verifyOtp({
                    token_hash: tokenHash,
                    type: 'recovery',
                });
                if (verifyError) {
                    setLinkError(
                        'This reset link has expired or has already been used. Please request a new one.'
                    );
                    setHasValidLink(false);
                    setSubmitting(false);
                    return;
                }
                setSessionEstablished(true);
            }

            const { error: updateError } = await supabase.auth.updateUser({ password });
            if (updateError) {
                setFormError(updateError.message || 'Could not update your password. Please try again.');
                setSubmitting(false);
                return;
            }

            setSuccess(true);
            if (typeof window !== 'undefined') {
                window.history.replaceState({}, '', '/reset-password');
            }
        } catch (err: any) {
            setFormError(err?.message || 'An unexpected error occurred. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (!ready) {
        return (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-10 h-10 text-primary animate-spin" />
                <p className="text-sm text-text-secondary">Checking your reset link...</p>
            </div>
        );
    }

    if (success) {
        return (
            <div className="space-y-5 text-center py-4">
                <div className="flex justify-center">
                    <div className="bg-emerald-50 p-4 rounded-full">
                        <CheckCircle2 className="w-12 h-12 text-emerald-500" />
                    </div>
                </div>
                <div className="space-y-2">
                    <h1 className="text-2xl font-bold text-text-primary">Password Updated</h1>
                    <p className="text-sm text-text-secondary leading-relaxed">
                        Your Medlud password has been reset successfully. You can now continue to your account.
                    </p>
                </div>
                <div className="flex flex-col gap-2.5 pt-2">
                    <Button
                        type="button"
                        fullWidth
                        size="lg"
                        onClick={() => router.replace('/dashboard')}
                        rightIcon={<ArrowRight size={18} />}
                    >
                        Go to My Dashboard
                    </Button>
                    <Link href="/login" className="text-sm text-primary hover:underline font-medium pt-1">
                        Return to Sign In
                    </Link>
                </div>
            </div>
        );
    }

    if (!hasValidLink) {
        return (
            <div className="space-y-5 text-center py-4">
                <div className="flex justify-center">
                    <div className="bg-red-50 p-4 rounded-full">
                        <AlertCircle className="w-12 h-12 text-red-500" />
                    </div>
                </div>
                <div className="space-y-2">
                    <h1 className="text-2xl font-bold text-text-primary">Reset Link Invalid</h1>
                    <p className="text-sm text-text-secondary leading-relaxed">
                        {linkError || 'This password reset link has expired or was already used.'}
                    </p>
                </div>
                <div className="flex flex-col gap-2.5 pt-2">
                    <Link href="/forgot-password" className="w-full">
                        <Button type="button" fullWidth size="lg" rightIcon={<ArrowRight size={18} />}>
                            Request New Reset Link
                        </Button>
                    </Link>
                    <Link href="/login" className="text-sm text-text-secondary hover:text-primary font-medium pt-1">
                        Back to Login
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <Link
                href="/login"
                className="inline-flex items-center gap-1 text-sm font-medium text-text-secondary hover:text-primary transition-colors group"
            >
                <ChevronLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
                Back to Login
            </Link>

            <div className="text-center space-y-2">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 border border-primary/15 p-2.5 flex items-center justify-center shadow-sm">
                    <div className="relative w-full h-full">
                        <Image
                            src="/medlud-logo.png"
                            alt="MedLud Logo"
                            fill
                            className="object-contain"
                        />
                    </div>
                </div>
                <h1 className="text-2xl font-extrabold text-text-primary tracking-tight pt-1">
                    Set New Password
                </h1>
                <p className="text-sm text-text-secondary">
                    Choose a strong password for your Medlud account
                </p>
            </div>

            {formError && (
                <div className="p-3 bg-red-50 text-red-600 border border-red-100 rounded-lg text-sm flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{formError}</span>
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                    label="New Password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="At least 8 characters"
                    required
                    minLength={8}
                    leftIcon={Lock}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    rightElement={
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="text-text-secondary hover:text-primary transition-colors p-1"
                            title={showPassword ? 'Hide password' : 'Show password'}
                        >
                            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                        </button>
                    }
                />

                <Input
                    label="Confirm New Password"
                    type={showConfirm ? 'text' : 'password'}
                    placeholder="Re-enter your new password"
                    required
                    minLength={8}
                    leftIcon={Lock}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    rightElement={
                        <button
                            type="button"
                            onClick={() => setShowConfirm(!showConfirm)}
                            className="text-text-secondary hover:text-primary transition-colors p-1"
                            title={showConfirm ? 'Hide password' : 'Show password'}
                        >
                            {showConfirm ? <EyeOff size={20} /> : <Eye size={20} />}
                        </button>
                    }
                />

                <Button
                    type="submit"
                    fullWidth
                    size="lg"
                    isLoading={submitting}
                    rightIcon={<ArrowRight size={18} />}
                >
                    Update Password
                </Button>
            </form>
        </div>
    );
}

export default function ResetPasswordPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-[320px] flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                </div>
            }
        >
            <ResetPasswordForm />
        </Suspense>
    );
}
