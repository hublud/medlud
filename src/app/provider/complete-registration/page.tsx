'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import { ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';

function CompleteRegistrationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [application, setApplication] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const validate = async () => {
      if (!token) {
        setError('Missing invitation token.');
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/providers/complete-registration?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Invalid invitation link');
        } else {
          setApplication(data.application);
        }
      } catch {
        setError('Unable to validate invitation link.');
      } finally {
        setLoading(false);
      }
    };
    validate();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/providers/complete-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');

      // Sign in automatically
      await supabase.auth.signInWithPassword({
        email: data.email,
        password,
      });

      router.push(data.redirectTo || '/dashboard/doctor');
    } catch (err: any) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const isDoctor = application?.role === 'doctor';

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      <main className="pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-lg mx-auto">
        {loading ? (
          <div className="bg-white rounded-2xl border border-border p-8 text-center text-text-secondary">
            Validating your invitation...
          </div>
        ) : error && !application ? (
          <div className="bg-white rounded-2xl border border-border p-8 text-center space-y-4">
            <AlertCircle size={36} className="mx-auto text-red-500" />
            <h1 className="text-xl font-bold text-text-primary">Invitation Unavailable</h1>
            <p className="text-sm text-text-secondary">{error}</p>
            <Link href="/login">
              <Button variant="primary">Go to Login</Button>
            </Link>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-border p-6 sm:p-8 shadow-sm space-y-6">
            <div className="text-center space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                <ShieldCheck size={14} /> Approved {isDoctor ? 'Doctor' : 'Nurse'}
              </span>
              <h1 className="text-2xl font-bold text-text-primary">
                Your Medlud {isDoctor ? 'Doctor' : 'Nurse'} Account Is Ready
              </h1>
              <p className="text-sm text-text-secondary">
                Your professional application has been approved. Complete your account registration to access your Medlud digital practice.
              </p>
            </div>

            <div className="bg-gray-50 rounded-2xl p-4 border border-border space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-text-secondary">Full Name</span>
                <strong className="text-text-primary">{application.full_name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Email</span>
                <strong className="text-text-primary">{application.email}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Phone</span>
                <strong className="text-text-primary">{application.phone}</strong>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">Create Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">Confirm Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-border text-primary"
                />
                <span>
                  I accept Medlud&apos;s <Link href="/terms" className="text-primary underline">Terms &amp; Conditions</Link> and{' '}
                  <Link href="/privacy-policy" className="text-primary underline">Privacy Policy</Link>.
                </span>
              </label>

              <Button type="submit" variant="primary" disabled={submitting} className="w-full py-3 flex items-center justify-center gap-2">
                <CheckCircle2 size={18} /> {submitting ? 'Creating Account...' : `Create My ${isDoctor ? 'Doctor' : 'Nurse'} Account`}
              </Button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

export default function CompleteProviderRegistrationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-text-secondary">Loading...</div>}>
      <CompleteRegistrationContent />
    </Suspense>
  );
}
