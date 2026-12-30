'use client';

import React, { useRef } from 'react';
import { User, ShieldCheck, CheckCircle2, Camera, Loader2 } from 'lucide-react';

interface ProfileHeaderProps {
    name: string;
    role: string;
    medludId: string;
    isVerified?: boolean;
    avatarUrl?: string;
    canUploadPhoto?: boolean;
    uploadingPhoto?: boolean;
    onPhotoSelect?: (file: File) => void;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
    name,
    role,
    medludId,
    isVerified = false,
    avatarUrl,
    canUploadPhoto = false,
    uploadingPhoto = false,
    onPhotoSelect,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && onPhotoSelect) {
            onPhotoSelect(file);
        }
        e.target.value = '';
    };

    return (
        <div className="bg-white rounded-3xl border border-border overflow-hidden shadow-sm">
            {/* Subtle gradient cover banner */}
            <div className="h-24 sm:h-28 bg-gradient-to-r from-emerald-800 via-primary to-teal-600 relative overflow-hidden">
                <div className="pointer-events-none absolute -top-12 -right-12 w-52 h-52 rounded-full bg-white/10 blur-2xl" />
                <div className="pointer-events-none absolute bottom-0 left-1/4 w-44 h-44 rounded-full bg-emerald-300/15 blur-2xl" />
            </div>

            <div className="px-6 sm:px-8 pb-6 flex flex-col sm:flex-row items-center sm:items-end gap-4 sm:gap-6 -mt-12 relative z-10">
                <div className="relative shrink-0 group">
                    <div className="w-24 h-24 rounded-2xl bg-white p-1.5 shadow-lg border border-border">
                        <div className="w-full h-full rounded-xl bg-primary/10 flex items-center justify-center text-primary overflow-hidden relative">
                            {avatarUrl ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src={avatarUrl} alt={name} className="w-full h-full object-cover" />
                            ) : (
                                <User size={38} />
                            )}
                            {uploadingPhoto && (
                                <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                                    <Loader2 size={22} className="text-white animate-spin" />
                                </div>
                            )}
                        </div>
                    </div>

                    {canUploadPhoto && (
                        <>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleFileChange}
                                className="hidden"
                                aria-label="Upload profile photo"
                            />
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploadingPhoto}
                                title="Update profile photo (shown on marketplace)"
                                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full bg-primary hover:bg-emerald-700 text-white border-2 border-white shadow-md flex items-center justify-center transition-colors disabled:opacity-60"
                            >
                                <Camera size={14} />
                            </button>
                        </>
                    )}

                    {!canUploadPhoto && isVerified && (
                        <div
                            className="absolute -bottom-1 -right-1 bg-emerald-600 text-white p-1 rounded-full border-2 border-white shadow-sm"
                            title="Verified Account"
                        >
                            <CheckCircle2 size={14} />
                        </div>
                    )}
                </div>

                <div className="text-center sm:text-left flex-1 sm:pb-1 space-y-1.5">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
                            {name}
                        </h1>
                        {isVerified ? (
                            <span className="inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-xs font-semibold w-fit mx-auto sm:mx-0">
                                <ShieldCheck size={13} /> Verified Account
                            </span>
                        ) : (
                            <span className="inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/70 text-xs font-semibold w-fit mx-auto sm:mx-0">
                                Pending Verification
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-text-secondary">
                        <span className="bg-primary/10 text-primary px-2.5 py-0.5 rounded-lg text-xs font-bold uppercase tracking-wide">
                            {role}
                        </span>
                        <span className="text-xs font-mono bg-gray-100 border border-border/70 px-2.5 py-0.5 rounded-lg text-slate-700 font-semibold">
                            MED-ID: {medludId}
                        </span>
                    </div>

                    {canUploadPhoto && (
                        <p className="text-[11px] text-text-secondary pt-0.5">
                            Click the camera icon to update your marketplace profile photo.
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
};
