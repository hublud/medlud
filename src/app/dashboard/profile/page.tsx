'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { compressImageToDataUrl } from '@/lib/imageUtils';
import { PersonalInfoCard } from '@/components/profile/PersonalInfoCard';
import { HealthInfoCard } from '@/components/profile/HealthInfoCard';
import { EmergencyContactsCard } from '@/components/profile/EmergencyContactsCard';
import { SecurityPrivacyCard } from '@/components/profile/SecurityPrivacyCard';
import { NotificationsCard } from '@/components/profile/NotificationsCard';
import { PermissionsCard } from '@/components/profile/PermissionsCard';
import { AccountActionsCard } from '@/components/profile/AccountActionsCard';
import { WalletCard } from '@/components/profile/WalletCard';
import { BankDetailsCard } from '@/components/profile/BankDetailsCard';
import { SupportCard } from '@/components/profile/SupportCard';

export default function ProfilePage() {
    const { user, profile, loading } = useAuth();
    const [practice, setPractice] = useState<any>(null);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [photoFeedback, setPhotoFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const role = (profile?.role || '').toLowerCase();
    const isMarketplaceProvider = ['doctor', 'nurse', 'midwife'].includes(role);
    const isProvider = ['doctor', 'nurse', 'midwife', 'staff', 'admin'].includes(role);

    useEffect(() => {
        if (!user || !isMarketplaceProvider) return;
        const loadPractice = async () => {
            try {
                const res = await fetch(`/api/practice?providerId=${user.id}`, { cache: 'no-store' });
                if (res.ok) {
                    const data = await res.json();
                    setPractice(data.practice || null);
                }
            } catch (err) {
                console.warn('Could not load practice photo on profile page:', err);
            }
        };
        loadPractice();
    }, [user, isMarketplaceProvider]);

    const handlePhotoUpload = async (file: File) => {
        if (!user) return;
        setUploadingPhoto(true);
        setPhotoFeedback(null);
        try {
            const compressed = await compressImageToDataUrl(file, 512, 0.85);
            const { data: { session } } = await supabase.auth.getSession();

            const res = await fetch('/api/practice', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
                },
                body: JSON.stringify({
                    provider_id: user.id,
                    profile_photo_url: compressed,
                    checklist_progress: {
                        ...(practice?.checklist_progress || {}),
                        photo_uploaded: true,
                    },
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Could not update profile photo.');
            }

            setPractice(data.practice);
            setPhotoFeedback({
                type: 'success',
                text: 'Profile photo updated! It will now display on the marketplace.',
            });
            setTimeout(() => setPhotoFeedback(null), 4000);
        } catch (err: any) {
            setPhotoFeedback({
                type: 'error',
                text: err.message || 'Failed to upload profile photo.',
            });
        } finally {
            setUploadingPhoto(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    if (!user) {
        return null;
    }

    const getFirstName = () => {
        if (profile?.full_name) return profile.full_name.split(' ')[0];
        const metaName = user?.user_metadata?.full_name;
        if (metaName) return metaName.split(' ')[0];
        return user?.email?.split('@')[0] || 'User';
    };

    const rawName = getFirstName();
    const formattedName = rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase();

    const getDisplayRole = () => {
        if (role === 'admin') return 'Admin';
        if (role === 'doctor') return 'Doctor';
        if (role === 'nurse') return 'Nurse';
        if (role === 'midwife') return 'Midwife';
        if (role === 'staff') return 'Staff';
        return 'Patient';
    };

    const userData = {
        name: practice?.full_name || formattedName,
        role: getDisplayRole(),
        medludId: profile?.med_id ? `PAT-${profile.med_id}` : 'N/A',
        isVerified: Boolean(practice?.is_verified || profile?.onboarding_completed),
    };

    return (
        <div className="min-h-screen bg-background pb-20">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
                {/* 1. Header Section */}
                <div className="space-y-4">
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary transition-colors group"
                    >
                        <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
                        <span>Back to Dashboard</span>
                    </Link>

                    <ProfileHeader
                        name={userData.name}
                        role={userData.role}
                        medludId={userData.medludId}
                        isVerified={userData.isVerified}
                        avatarUrl={practice?.profile_photo_url || undefined}
                        canUploadPhoto={isMarketplaceProvider && Boolean(practice)}
                        uploadingPhoto={uploadingPhoto}
                        onPhotoSelect={handlePhotoUpload}
                    />

                    {photoFeedback && (
                        <div
                            className={`px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-2 border ${
                                photoFeedback.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                        >
                            {photoFeedback.type === 'success' && (
                                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                            )}
                            {photoFeedback.text}
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column: Personal & Health Info */}
                    <div className="lg:col-span-2 space-y-6">
                        <PersonalInfoCard />
                        <HealthInfoCard role={isProvider ? 'PROVIDER' : 'PATIENT'} />
                        <EmergencyContactsCard />
                    </div>

                    {/* Right Column: Settings & Preferences */}
                    <div className="space-y-6">
                        <WalletCard />
                        <BankDetailsCard />
                        <SupportCard />
                        <SecurityPrivacyCard />
                        <NotificationsCard />
                        <PermissionsCard />
                        <AccountActionsCard />
                    </div>
                </div>

                <div className="text-center pt-8 text-xs text-text-secondary">
                    <p>MedLud v1.0.2 • Powered by HubLud Technology</p>
                </div>
            </div>
        </div>
    );
}
