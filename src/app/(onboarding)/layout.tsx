'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { getRedirectPath } from '@/utils/redirects';

export default function OnboardingLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const { user, profile, loading } = useAuth();

    const [showWelcome, setShowWelcome] = React.useState(false);

    useEffect(() => {
        if (loading) return;

        // 1. If NOT logged in and on a protected step page, send to login
        const protectedStepPages = ['/health-profile', '/emergency-contact', '/permissions', '/completion'];
        if (!user && protectedStepPages.includes(pathname)) {
            console.log('[OnboardingLayout] Not logged in on protected page, redirecting to login');
            router.push('/login');
            return;
        }

        // 2. If logged in, handle routing dynamically based on profile
        if (user && profile) {
            const rawRedirectTo =
                typeof window !== 'undefined'
                    ? new URLSearchParams(window.location.search).get('redirectTo')
                    : null;
            const safeRedirectTo =
                rawRedirectTo && rawRedirectTo.startsWith('/') && !rawRedirectTo.startsWith('//')
                    ? rawRedirectTo
                    : null;
            const redirectPath = safeRedirectTo || getRedirectPath(profile);
            const preAuthPages = ['/welcome', '/account-type', '/login', '/verify-email', '/basic-info'];

            // Redirect away from pre-auth pages if logged in (preserving redirectTo!)
            if (preAuthPages.includes(pathname)) {
                console.log(`[OnboardingLayout] Redirecting from pre-auth page ${pathname} to: ${redirectPath}`);
                router.replace(redirectPath);
                return;
            }

            // Pages that are always accessible regardless of onboarding status
            const alwaysAccessible = ['/forgot-password', '/reset-password', '/completion'];

            // Redirect if onboarding is complete but they are still on onboarding step pages
            if (profile.onboarding_completed === true && !alwaysAccessible.includes(pathname)) {
                console.log(`[OnboardingLayout] Onboarding complete, redirecting to: ${redirectPath}`);
                router.replace(redirectPath);
                return;
            }

            // Show welcome toast on step pages once on first load
            if (profile.onboarding_completed !== true) {
                const showTimer = setTimeout(() => setShowWelcome(true), 0);
                const hideTimer = setTimeout(() => setShowWelcome(false), 4000);
                return () => {
                    clearTimeout(showTimer);
                    clearTimeout(hideTimer);
                };
            }
        }
    }, [user, profile, loading, pathname, router]);

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    const firstName = profile?.full_name?.split(' ')[0] || user?.user_metadata?.full_name?.split(' ')[0] || 'User';

    // Progress Bar Logic
    const steps = [
        { id: 'basic-info', label: 'Basic Info', path: '/basic-info' },
        { id: 'health-profile', label: 'Health Profile', path: '/health-profile' },
        { id: 'emergency-contact', label: 'Emergency Contact', path: '/emergency-contact' },
        { id: 'permissions', label: 'Permissions', path: '/permissions' }
    ];

    const currentStepIndex = steps.findIndex(step => pathname.includes(step.path));
    const showProgress = currentStepIndex !== -1;
    const progress = showProgress ? ((currentStepIndex + 1) / steps.length) * 100 : 0;

    return (
        <div className="min-h-screen flex flex-col items-center justify-center py-10 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-emerald-50/60 via-background to-background relative overflow-hidden">
            {/* Ambient Gradient Elements */}
            <div className="pointer-events-none absolute -top-24 -right-20 -z-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-20 -z-10 w-96 h-96 bg-secondary/10 rounded-full blur-3xl" />

            {/* Success Toast */}
            {showWelcome && (
                <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-top-full duration-500">
                    <div className="bg-emerald-600 text-white px-5 py-2.5 rounded-full shadow-2xl flex items-center gap-2.5 border border-emerald-400">
                        <div className="bg-white/20 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold">
                            ✓
                        </div>
                        <p className="text-sm font-semibold">{firstName}, you are logged in!</p>
                    </div>
                </div>
            )}

            <div className="w-full max-w-md space-y-5">
                {/* Progress Bar */}
                {showProgress && (
                    <div className="bg-white/90 backdrop-blur-sm p-4 rounded-2xl border border-border shadow-sm space-y-2.5">
                        <div className="flex justify-between items-center text-[11px] font-bold text-text-secondary uppercase tracking-widest">
                            <span>Step {currentStepIndex + 1} of {steps.length}</span>
                            <span className="text-primary">{steps[currentStepIndex].label}</span>
                        </div>
                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-primary to-teal-500 rounded-full transition-all duration-700 ease-out"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                        <div className="flex justify-between gap-2">
                            {steps.map((_, i) => (
                                <div
                                    key={i}
                                    className={`h-1 flex-1 rounded-full transition-colors duration-500 ${
                                        i <= currentStepIndex ? 'bg-primary' : 'bg-gray-200'
                                    }`}
                                />
                            ))}
                        </div>
                    </div>
                )}

                <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-xl shadow-slate-900/5 border border-border">
                    {children}
                </div>
            </div>
        </div>
    );
}
