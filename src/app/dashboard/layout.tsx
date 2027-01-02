'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const { user, profile, loading, signOut } = useAuth();

    useEffect(() => {
        if (!loading) {
            const staffRoles = ['doctor', 'nurse', 'midwife', 'nurse-assistant', 'mental-health', 'admin'];
            const userRole = profile?.role || 'patient';
            const isStaffOrAdmin = staffRoles.includes(userRole);
            const sharedProviderDoctorPaths = [
                '/dashboard/doctor/earnings',
                '/dashboard/doctor/availability',
                '/dashboard/doctor/rate-card',
            ];
            const isSharedProviderRoute = sharedProviderDoctorPaths.some((p) => pathname.startsWith(p));

            console.log('[DashboardLayout] Auth State:', {
                hasUser: !!user,
                hasProfile: !!profile,
                role: userRole,
                onboarding_completed: profile?.onboarding_completed,
                isStaffOrAdmin
            });

            if (!user) {
                console.log('[DashboardLayout] No user found, redirecting to login');
                const currentPath =
                    typeof window !== 'undefined'
                        ? `${window.location.pathname}${window.location.search}`
                        : pathname;
                router.replace(`/login?redirectTo=${encodeURIComponent(currentPath)}`);
            } else if (
                profile?.facility_staff &&
                !pathname.startsWith('/dashboard/staff/emr') &&
                !pathname.startsWith('/dashboard/telemedicine/session') &&
                !pathname.startsWith('/dashboard/telemedicine/print')
            ) {
                console.log('[DashboardLayout] SaaS facility staff detected on dashboard, redirecting to SaaS dashboard');
                router.push('/saas/dashboard');
            } else if (userRole === 'admin') {
                console.log('[DashboardLayout] Admin detected on user dashboard, redirecting to admin panel');
                router.push('/admin');
            } else if ((pathname === '/dashboard' || pathname === '/dashboard/patient') && userRole !== 'patient') {
                if (userRole === 'doctor') {
                    router.replace('/dashboard/doctor');
                } else if (userRole === 'nurse' || userRole === 'midwife') {
                    router.replace('/dashboard/nurse');
                } else if (['nurse-assistant', 'mental-health'].includes(userRole)) {
                    router.replace('/dashboard/staff');
                } else if (userRole === 'partner') {
                    router.replace('/dashboard/partner');
                }
            } else if (
                pathname.startsWith('/dashboard/doctor') &&
                userRole !== 'doctor' &&
                !(isSharedProviderRoute && ['nurse', 'midwife'].includes(userRole))
            ) {
                router.replace('/dashboard');
            } else if (pathname.startsWith('/dashboard/nurse') && !['nurse', 'midwife'].includes(userRole)) {
                router.replace('/dashboard');
            } else if (pathname.startsWith('/dashboard/partner') && userRole !== 'partner') {
                router.replace('/dashboard');
            } else if (
                pathname.startsWith('/dashboard/staff') &&
                !['doctor', 'nurse', 'midwife', 'nurse-assistant', 'mental-health'].includes(userRole) &&
                !profile?.facility_staff
            ) {
                router.replace('/dashboard');
            } else if (profile && profile.onboarding_completed === false && profile.role === 'patient' && !isStaffOrAdmin) {
                // Only redirect to onboarding if NOT staff/admin AND onboarding not completed
                let currentStep = profile.onboarding_step || 'health-profile';
                // Rescue users stuck on basic-info or emergency-contact from stale state
                if (currentStep === 'basic-info') currentStep = 'health-profile';
                console.log('[DashboardLayout] Profile incomplete, redirecting to step:', currentStep);

                const stepPaths = {
                    'health-profile': '/health-profile',
                    'emergency-contact': '/emergency-contact',
                    'permissions': '/permissions',
                    'completed': '/completion'
                };
                const targetPath = stepPaths[currentStep as keyof typeof stepPaths] || '/health-profile';
                router.push(targetPath);
            } else if (profile && profile.onboarding_completed === true) {
                console.log('[DashboardLayout] Profile complete, staying on dashboard');
            } else if (!profile && user) {
                console.warn('[DashboardLayout] Profile missing for authenticated user');
            }
        }
    }, [user, profile, loading, router, pathname]);

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center p-6">
                <div className="flex flex-col items-center gap-6 text-center max-w-sm">
                    <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <div className="space-y-2">
                        <p className="text-text-primary text-xl font-bold animate-pulse">Connecting to MedLud...</p>
                        <p className="text-text-secondary text-sm">This usually takes a few seconds. If it stays like this, please try refreshing the page.</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!user || !profile) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center p-6">
                <div className="flex flex-col items-center gap-6 text-center max-w-sm">
                    <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <div className="space-y-4">
                        <p className="text-text-primary text-xl font-bold">Verifying account...</p>
                        <p className="text-text-secondary text-sm">
                            We're setting up your workspace. This usually takes just a few seconds.
                        </p>
                        <div className="pt-4 flex flex-col gap-3">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => window.location.reload()}
                                className="w-full"
                            >
                                Refresh Page
                            </Button>
                            {user && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={async () => {
                                        await signOut();
                                        router.push('/login');
                                    }}
                                    className="w-full"
                                >
                                    Sign Out
                                </Button>
                            )}
                            <p className="text-[10px] text-text-secondary">
                                If you're stuck here, try clearing your browser cache or logging out and back in.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
