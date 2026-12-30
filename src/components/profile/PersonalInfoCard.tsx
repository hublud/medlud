'use client';

import React, { useState } from 'react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { User, Mail, Phone, MapPin, Edit2, Save, X, CheckCircle2, Globe } from 'lucide-react';
import { NIGERIAN_STATES } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';

const COUNTRY_OPTIONS = [
    { value: 'NG', label: 'Nigeria' },
    { value: 'GH', label: 'Ghana' },
    { value: 'KE', label: 'Kenya' },
    { value: 'ZA', label: 'South Africa' },
    { value: 'OTHER', label: 'Other' },
];

export const PersonalInfoCard = () => {
    const { user, profile, updateProfile } = useAuth();
    const [isEditing, setIsEditing] = useState(false);
    const [loading, setLoading] = useState(false);
    const [savedToast, setSavedToast] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    const meta = user?.user_metadata || {};

    const getInitialForm = () => {
        const resolvedName = profile?.full_name || meta.full_name || '';
        const nameParts = resolvedName.trim().split(/\s+/).filter(Boolean);
        return {
            firstName: nameParts[0] || '',
            lastName: nameParts.slice(1).join(' ') || '',
            email: profile?.email || user?.email || '',
            phone: profile?.phone || meta.phone || '',
            country: profile?.country || meta.country || 'NG',
            state: profile?.state || meta.state || '',
        };
    };

    const [formData, setFormData] = useState(getInitialForm);

    React.useEffect(() => {
        if (!isEditing) {
            setFormData(getInitialForm());
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [profile, user, isEditing]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleCancel = () => {
        setFormData(getInitialForm());
        setSaveError(null);
        setIsEditing(false);
    };

    const handleSave = async () => {
        setLoading(true);
        setSaveError(null);
        const updates = {
            full_name: `${formData.firstName} ${formData.lastName}`.trim(),
            phone: formData.phone.trim(),
            country: formData.country,
            state: formData.state.trim(),
        };

        const { error } = await updateProfile(updates);

        if (error) {
            setSaveError(error.message || 'Could not save changes. Please try again.');
        } else {
            setIsEditing(false);
            setSavedToast(true);
            setTimeout(() => setSavedToast(false), 3000);
        }
        setLoading(false);
    };

    const isNigeria = formData.country === 'Nigeria' || formData.country === 'NG';

    return (
        <section className="bg-white rounded-3xl border border-border p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-border/70">
                <div>
                    <h2 className="text-lg font-bold text-text-primary">Personal Information</h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                        Your contact details and location used across bookings and records.
                    </p>
                </div>

                {!isEditing ? (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditing(true)}
                        className="rounded-xl flex items-center gap-1.5 shrink-0"
                    >
                        <Edit2 size={14} /> Edit
                    </Button>
                ) : (
                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleCancel}
                            disabled={loading}
                            className="rounded-xl flex items-center gap-1 text-red-600 border-red-200 hover:bg-red-50"
                        >
                            <X size={14} /> Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleSave}
                            isLoading={loading}
                            className="rounded-xl flex items-center gap-1"
                        >
                            <Save size={14} /> Save
                        </Button>
                    </div>
                )}
            </div>

            {savedToast && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    Personal information updated successfully.
                </div>
            )}

            {saveError && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                    {saveError}
                </div>
            )}

            <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                        label="First Name"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleChange}
                        disabled={!isEditing}
                        leftIcon={User}
                    />
                    <Input
                        label="Last Name"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleChange}
                        disabled={!isEditing}
                        leftIcon={User}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                        label="Email Address"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        disabled
                        leftIcon={Mail}
                    />
                    <Input
                        label="Mobile Number"
                        name="phone"
                        placeholder="Not provided yet"
                        value={formData.phone}
                        onChange={handleChange}
                        disabled={!isEditing}
                        leftIcon={Phone}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Select
                        label="Country"
                        name="country"
                        options={COUNTRY_OPTIONS}
                        value={formData.country}
                        onChange={handleChange}
                        disabled={!isEditing}
                        leftIcon={Globe}
                    />
                    {isNigeria ? (
                        <Select
                            label="State / Region"
                            name="state"
                            options={[{ value: '', label: 'Select State' }, ...NIGERIAN_STATES]}
                            value={formData.state}
                            onChange={handleChange}
                            disabled={!isEditing}
                            leftIcon={MapPin}
                        />
                    ) : (
                        <Input
                            label="State / Region"
                            name="state"
                            placeholder="Not provided yet"
                            value={formData.state}
                            onChange={handleChange}
                            disabled={!isEditing}
                            leftIcon={MapPin}
                        />
                    )}
                </div>
            </div>
        </section>
    );
};
