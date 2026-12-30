'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import { Stethoscope, HeartHandshake, UserPlus, CheckCircle2, ShieldCheck, ArrowRight } from 'lucide-react';

type JoinRole = 'select' | 'doctor' | 'nurse';

export default function JoinMedludPage() {
  const [selectedRole, setSelectedRole] = useState<JoinRole>('select');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    date_of_birth: '',
    qualifications: '',
    institution_attended: '',
    speciality: '',
    years_of_experience: '',
    registration_number: '',
    practising_licence_number: '',
    biography: '',
    profile_photo_url: '',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setForm((prev) => ({ ...prev, profile_photo_url: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent, asDraft = false) => {
    e.preventDefault();
    if (selectedRole === 'select') return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/providers/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          role: selectedRole,
          regulatory_body: selectedRole === 'doctor' ? 'MDCN' : 'NMCN',
          status: asDraft ? 'Draft' : 'Submitted',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      <main className="pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary mb-4">
            <ShieldCheck size={14} /> Medlud Healthcare Network
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold text-text-primary tracking-tight mb-4">
            Join Medlud
          </h1>
          <p className="text-text-secondary text-base sm:text-lg">
            Whether you are a patient seeking quality care or a licensed doctor or nurse building your digital practice, start here.
          </p>
        </div>

        {submitted ? (
          <div className="max-w-xl mx-auto bg-white rounded-2xl border border-border p-8 text-center shadow-sm">
            <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 size={32} />
            </div>
            <h2 className="text-2xl font-bold text-text-primary mb-2">Application Received</h2>
            <p className="text-text-secondary mb-6">
              Thank you for applying to join Medlud as a {selectedRole === 'doctor' ? 'Doctor' : 'Nurse'}. Our medical credentialing team will verify your {selectedRole === 'doctor' ? 'MDCN' : 'NMCN'} registration and notify you once approved.
            </p>
            <div className="flex justify-center gap-3">
              <Link href="/">
                <Button variant="outline">Back to Home</Button>
              </Link>
              <Button variant="primary" onClick={() => { setSubmitted(false); setSelectedRole('select'); }}>
                Submit Another
              </Button>
            </div>
          </div>
        ) : selectedRole === 'select' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Option A: Patient */}
            <div className="group bg-white rounded-3xl border border-border p-7 flex flex-col justify-between shadow-sm hover:shadow-lg hover:border-secondary/40 transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-secondary/10 text-secondary flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                  <UserPlus size={24} />
                </div>
                <h2 className="text-xl font-bold text-text-primary mb-2">Join as a Patient</h2>
                <p className="text-sm text-text-secondary mb-5 leading-relaxed">
                  Create your permanent Medlud Patient ID, discover verified doctors and nurses, book consultations, and access your medical record.
                </p>
                <ul className="space-y-2 text-xs text-text-secondary mb-6">
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-secondary shrink-0" /> Instant verified provider booking</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-secondary shrink-0" /> Lifetime MED ID &amp; health history</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-secondary shrink-0" /> Digital prescriptions &amp; lab results</li>
                </ul>
              </div>
              <Link href="/basic-info?role=patient">
                <Button variant="primary" className="w-full rounded-xl py-2.5 flex items-center justify-center gap-2">
                  Create Patient Account <ArrowRight size={16} />
                </Button>
              </Link>
            </div>

            {/* Option B: Doctor */}
            <div className="relative group bg-white rounded-3xl border-2 border-primary/40 p-7 flex flex-col justify-between shadow-md hover:shadow-xl transition-all">
              <span className="absolute -top-3 right-6 px-3 py-0.5 rounded-full bg-primary text-white text-[11px] font-bold tracking-wide shadow-sm">
                MDCN Verified
              </span>
              <div>
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                  <Stethoscope size={24} />
                </div>
                <h2 className="text-xl font-bold text-text-primary mb-2">Apply as a Doctor</h2>
                <p className="text-sm text-text-secondary mb-5 leading-relaxed">
                  Establish your own digital practice on Medlud. Set your own consultation rate card, manage availability, and use AI Clinical Copilot.
                </p>
                <ul className="space-y-2 text-xs text-text-secondary mb-6">
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-primary shrink-0" /> Custom rate card &amp; schedule</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-primary shrink-0" /> Shareable patient booking links</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-primary shrink-0" /> Automated payouts &amp; AI notes</li>
                </ul>
              </div>
              <Button variant="primary" className="w-full rounded-xl py-2.5 flex items-center justify-center gap-2 shadow-sm shadow-primary/20" onClick={() => setSelectedRole('doctor')}>
                Apply as a Doctor <ArrowRight size={16} />
              </Button>
            </div>

            {/* Option C: Nurse */}
            <div className="relative group bg-white rounded-3xl border border-border p-7 flex flex-col justify-between shadow-sm hover:shadow-lg hover:border-amber-300 transition-all">
              <span className="absolute -top-3 right-6 px-3 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold tracking-wide">
                NMCN Verified
              </span>
              <div>
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                  <HeartHandshake size={24} />
                </div>
                <h2 className="text-xl font-bold text-text-primary mb-2">Apply as a Nurse</h2>
                <p className="text-sm text-text-secondary mb-5 leading-relaxed">
                  Offer approved nursing services such as maternal health education, breastfeeding support, postnatal guidance, and telenursing.
                </p>
                <ul className="space-y-2 text-xs text-text-secondary mb-6">
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-amber-600 shrink-0" /> Approved telenursing services</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-amber-600 shrink-0" /> Maternal &amp; postnatal care tools</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-amber-600 shrink-0" /> Verified public nurse profile</li>
                </ul>
              </div>
              <Button variant="outline" className="w-full rounded-xl py-2.5 flex items-center justify-center gap-2 border-primary text-primary hover:bg-primary/5" onClick={() => setSelectedRole('nurse')}>
                Apply as a Nurse <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-border p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-border">
              <div>
                <h2 className="text-2xl font-bold text-text-primary">
                  {selectedRole === 'doctor' ? 'Doctor Practice Application' : 'Nurse Practice Application'}
                </h2>
                <p className="text-sm text-text-secondary">
                  All credentials are verified by Medlud administrators before your digital practice goes live.
                </p>
              </div>
              <Button variant="outline" size="sm" className="whitespace-nowrap shrink-0" onClick={() => setSelectedRole('select')}>
                ← Back
              </Button>
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-5">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-gray-50 border border-border">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center overflow-hidden shrink-0 border border-border">
                  {form.profile_photo_url ? (
                    <img src={form.profile_photo_url} alt="Headshot preview" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs font-medium text-text-secondary text-center px-1">Photo</span>
                  )}
                </div>
                <div className="flex-1">
                  <label className="block text-sm font-medium text-text-primary mb-1">
                    Professional Headshot / Profile Photograph
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="block w-full text-xs text-text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">Full Name *</label>
                  <input name="full_name" required value={form.full_name} onChange={handleChange} placeholder="Dr. John Doe" className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">Phone Number *</label>
                  <input name="phone" required value={form.phone} onChange={handleChange} placeholder="+234 800 000 0000" className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">Email Address *</label>
                  <input name="email" type="email" required value={form.email} onChange={handleChange} placeholder="doctor@example.com" className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">Date of Birth</label>
                  <input name="date_of_birth" type="date" value={form.date_of_birth} onChange={handleChange} className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">
                    {selectedRole === 'doctor' ? 'Medical Qualifications *' : 'Nursing Qualifications *'}
                  </label>
                  <input name="qualifications" required value={form.qualifications} onChange={handleChange} placeholder={selectedRole === 'doctor' ? 'MBBS, FWACP' : 'RN, RM, BNSc'} className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">Institution Attended *</label>
                  <input name="institution_attended" required value={form.institution_attended} onChange={handleChange} placeholder="University of Lagos" className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">
                    {selectedRole === 'doctor' ? 'Speciality *' : 'Nursing Speciality *'}
                  </label>
                  <input name="speciality" required value={form.speciality} onChange={handleChange} placeholder={selectedRole === 'doctor' ? 'General Practice / Pediatrics' : 'Maternal & Child Health'} className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">Years of Experience *</label>
                  <input name="years_of_experience" type="number" min="0" required value={form.years_of_experience} onChange={handleChange} placeholder="5" className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">
                    {selectedRole === 'doctor' ? 'MDCN Registration Number *' : 'NMCN Registration Number *'}
                  </label>
                  <input name="registration_number" required value={form.registration_number} onChange={handleChange} placeholder={selectedRole === 'doctor' ? 'MDCN/R/12345' : 'NMCN/RN/12345'} className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1">Practising Licence Number</label>
                  <input name="practising_licence_number" value={form.practising_licence_number} onChange={handleChange} placeholder="Annual Practising Licence ID" className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">Professional Biography</label>
                <textarea name="biography" rows={4} value={form.biography} onChange={handleChange} placeholder="Briefly describe your clinical experience, areas of interest, and approach to patient care..." className="w-full px-3.5 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Button type="submit" variant="primary" disabled={submitting} className="flex-1">
                  {submitting ? 'Submitting...' : 'Submit Application'}
                </Button>
                <Button type="button" variant="outline" disabled={submitting} onClick={(e) => handleSubmit(e, true)}>
                  Save as Draft
                </Button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
