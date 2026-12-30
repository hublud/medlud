'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { User, Mail, Phone, Lock, Globe, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { NIGERIAN_STATES } from '@/lib/constants';

const getPasswordStrengthError = (password: string): string | null => {
    if (password.length < 8) {
        return "Password must be at least 8 characters long.";
    }
    if (!/[A-Z]/.test(password)) {
        return "Password must contain at least one uppercase letter.";
    }
    if (!/[a-z]/.test(password)) {
        return "Password must contain at least one lowercase letter.";
    }
    if (!/\d/.test(password)) {
        return "Password must contain at least one number.";
    }
    if (!/[@$!%*?&#_]/.test(password)) {
        return "Password must contain at least one special character (e.g. @$!%*?&#_).";
    }
    return null;
};

export default function BasicInfoPage() {
    const router = useRouter();
    const { signUp } = useAuth();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        showPassword: false,
        country: 'NG',
        state: ''
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Enforce strong password validation
        const passwordError = getPasswordStrengthError(formData.password);
        if (passwordError) {
            setError(passwordError);
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const fullName = `${formData.firstName} ${formData.lastName}`;
            const { data, error } = await signUp(formData.email, formData.password, {
                full_name: fullName,
                phone: formData.phone,
                country: formData.country,
                state: formData.state
            });

            if (error) {
                setError(error.message);
                setLoading(false);
                return;
            }

            // Success redirect - pass email for verification page
            router.push(`/verify-email?email=${encodeURIComponent(formData.email)}`);
        } catch (err: any) {
            setError('Failed to create account. Please try again.');
            setLoading(false);
        }
    };

    return (
        <div className="space-y-5">
            <button
                type="button"
                onClick={() => router.push('/join')}
                className="inline-flex items-center text-sm font-medium text-text-secondary hover:text-primary transition-colors group"
            >
                <ArrowLeft size={16} className="mr-1.5 group-hover:-translate-x-0.5 transition-transform" />
                Back
            </button>
            <div className="text-center space-y-1">
                <h1 className="text-2xl font-extrabold text-text-primary tracking-tight">Tell us about yourself</h1>
                <p className="text-sm text-text-secondary">We need these details to set up your Medlud account</p>
            </div>

            {error && (
                <div className="p-3 bg-red-50 text-red-600 border border-red-100 rounded-lg text-sm text-center">
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <Input
                        label="First Name"
                        name="firstName"
                        placeholder="e.g. Ade"
                        required
                        leftIcon={User}
                        value={formData.firstName}
                        onChange={handleChange}
                    />
                    <Input
                        label="Last Name"
                        name="lastName"
                        placeholder="e.g. Okafor"
                        required
                        leftIcon={User}
                        value={formData.lastName}
                        onChange={handleChange}
                    />
                </div>

                <Input
                    label="Email Address"
                    name="email"
                    type="email"
                    placeholder="your@email.com"
                    leftIcon={Mail}
                    value={formData.email}
                    onChange={handleChange}
                />

                <Input
                    label="Phone Number"
                    name="phone"
                    type="tel"
                    placeholder="+234 800 000 0000"
                    required
                    leftIcon={Phone}
                    value={formData.phone}
                    onChange={handleChange}
                />

                <Input
                    label="Password"
                    name="password"
                    type={formData.showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    required
                    leftIcon={Lock}
                    value={formData.password}
                    onChange={handleChange}
                    rightElement={
                        <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, showPassword: !prev.showPassword }))}
                            className="text-text-secondary hover:text-primary transition-colors p-1"
                            title={formData.showPassword ? 'Hide password' : 'Show password'}
                        >
                            {formData.showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                        </button>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Select
                        label="Country"
                        name="country"
                        options={[
                            { value: 'NG', label: 'Nigeria' },
                            { value: 'GH', label: 'Ghana' },
                            { value: 'KE', label: 'Kenya' },
                            { value: 'ZA', label: 'South Africa' },
                            { value: 'OTHER', label: 'Other' }
                        ]}
                        value={formData.country}
                        onChange={handleChange}
                        required
                    />

                    {formData.country === 'NG' ? (
                        <Select
                            label="State"
                            name="state"
                            options={[{ value: '', label: 'Select State' }, ...NIGERIAN_STATES]}
                            value={formData.state || ''}
                            onChange={handleChange}
                            required
                        />
                    ) : (
                        <Input
                            label="State / Region"
                            name="state"
                            placeholder="State or Region"
                            value={formData.state || ''}
                            onChange={handleChange}
                        />
                    )}
                </div>

                <p className="text-xs text-text-secondary">
                    By continuing, you agree to our <Link href="/terms" className="text-primary font-medium hover:underline">Terms of Service</Link> and <Link href="/privacy-policy" className="text-primary font-medium hover:underline">Privacy Policy</Link>.
                </p>

                <Button type="submit" fullWidth size="lg" className="mt-4" isLoading={loading}>
                    Continue
                </Button>
            </form>
        </div>
    );
}
