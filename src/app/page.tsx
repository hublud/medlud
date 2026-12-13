'use client';

import React from 'react';
import Link from 'next/link';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import {
  Stethoscope,
  HeartHandshake,
  ShieldCheck,
  ArrowRight,
  CreditCard,
  Calendar,
  Link2,
  Brain,
  Wallet,
  Building2,
  FlaskConical,
  Pill,
  Hospital,
  UserCheck,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-text-primary">
      <PublicNavbar />

      {/* Hero Section */}
      <section className="pt-28 pb-16 sm:pt-32 sm:pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">
              <Sparkles size={14} /> Empowering Healthcare Through Intelligence
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-text-primary leading-[1.1]">
              Your Digital Healthcare Practice &amp;{' '}
              <span className="text-primary">Trusted Marketplace</span>
            </h1>

            <p className="text-base sm:text-lg text-text-secondary max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              Medlud connects patients across Nigeria with MDCN-verified doctors and NMCN-verified nurses.
              Every approved professional runs their own digital practice—controlling their rate card,
              availability, and patient relationships—powered by Medlud AI Clinical Copilot.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-wrap gap-3 justify-center lg:justify-start pt-2">
              <Link href="/find-doctor">
                <Button variant="primary" size="lg" className="px-6 py-3.5 text-base shadow-lg shadow-primary/20 flex items-center gap-2">
                  Find a Doctor or Nurse <ArrowRight size={18} />
                </Button>
              </Link>
              <Link href="/welcome">
                <Button variant="outline" size="lg" className="px-6 py-3.5 text-base border-2 hover:bg-gray-50">
                  Create Patient Account
                </Button>
              </Link>
            </div>

            {/* Provider CTAs */}
            <div className="flex flex-wrap items-center gap-4 justify-center lg:justify-start pt-2 text-sm">
              <span className="text-text-secondary font-medium">Are you a healthcare professional?</span>
              <Link href="/join" className="font-semibold text-primary hover:underline inline-flex items-center gap-1">
                Join as a Doctor <ArrowRight size={14} />
              </Link>
              <Link href="/join" className="font-semibold text-amber-700 hover:underline inline-flex items-center gap-1">
                Join as a Nurse <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          {/* Right Visual Card */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-border p-3 shadow-xl overflow-hidden">
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-gray-100">
                <img
                  src="/hero-doctor-patient.jpg"
                  alt="Medlud verified doctor consulting with a patient"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="pt-3 px-2 pb-1 flex items-center justify-between text-xs text-text-secondary">
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                  <ShieldCheck size={14} /> MDCN &amp; NMCN Verified Providers
                </span>
                <span className="font-medium">AI Clinical Copilot</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-16 sm:py-20 bg-white border-y border-border px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-bold text-text-primary">How Medlud Works</h2>
            <p className="text-text-secondary mt-2">
              Built for two seamless experiences: patients seeking trusted care and providers running their own digital practices.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-background border border-border space-y-3">
              <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <Stethoscope size={22} />
              </div>
              <h3 className="text-lg font-bold">1. Discover Verified Providers</h3>
              <p className="text-sm text-text-secondary">
                Search MDCN-verified doctors and NMCN-verified nurses by speciality, location, consultation type, price, and real-time availability.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-background border border-border space-y-3">
              <div className="w-11 h-11 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center">
                <UserCheck size={22} />
              </div>
              <h3 className="text-lg font-bold">2. One Permanent Patient ID</h3>
              <p className="text-sm text-text-secondary">
                Register once to receive your permanent Medlud Patient ID (<code className="text-xs font-mono">MED-PAT-XXXXXXXX</code>) and longitudinal medical record across all consultations.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-background border border-border space-y-3">
              <div className="w-11 h-11 rounded-xl bg-accent/15 text-amber-700 flex items-center justify-center">
                <Brain size={22} />
              </div>
              <h3 className="text-lg font-bold">3. Consult with AI Copilot</h3>
              <p className="text-sm text-text-secondary">
                Connect via chat, audio, or video. Medlud AI assists doctors with clinical transcription, symptom extraction, and structured summaries.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* For Healthcare Professionals */}
      <section id="for-professionals" className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">For Doctors &amp; Nurses</span>
            <h2 className="text-3xl font-bold text-text-primary mt-1">
              Own Your Digital Practice on Medlud
            </h2>
            <p className="text-text-secondary mt-2">
              Bring your existing patients via secure consultation links and attract new patients through the public Medlud marketplace.
            </p>
          </div>
          <Link href="/join">
            <Button variant="primary" className="flex items-center gap-2">
              Apply to Join Medlud <ArrowRight size={16} />
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            { icon: CreditCard, title: 'Flexible Care Options', desc: 'Offer Chat, Audio, Video, and Follow-up consultations tailored to your patients\' needs, comfort, and schedule.' },
            { icon: Calendar, title: 'Availability & Scheduling', desc: 'Control your working hours, consultation slots, breaks, and daily limits with automatic double-booking prevention.' },
            { icon: Link2, title: 'Consultation Link Generator', desc: 'Generate secure, rate-card-linked booking URLs to share with your existing patients on WhatsApp, SMS, or Email.' },
            { icon: Brain, title: 'AI Clinical Copilot', desc: 'Real-time clinical marker detection, audio transcription, and doctor-approved structured consultation summaries.' },
            { icon: Wallet, title: 'Patient Continuity & Follow-Up', desc: 'Maintain longitudinal medical records, track follow-up care, and build lasting relationships with every patient you serve.' },
            { icon: HeartHandshake, title: 'Nursing Digital Practice', desc: 'Dedicated workspace for NMCN-verified nurses offering approved maternal, child health, and telenursing services.' },
          ].map((item) => (
            <div key={item.title} className="bg-white p-6 rounded-2xl border border-border shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <item.icon size={20} />
              </div>
              <h3 className="text-base font-bold text-text-primary">{item.title}</h3>
              <p className="text-sm text-text-secondary">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Healthcare Partners */}
      <section id="partners" className="py-16 bg-white border-y border-border px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-3xl font-bold text-text-primary">Connected Healthcare Partner Network</h2>
            <p className="text-text-secondary mt-2">
              Seamless coordination from virtual consultation to diagnostics, prescriptions, and hospital referrals.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-background border border-border flex items-start gap-4">
              <FlaskConical className="text-primary shrink-0 mt-1" size={24} />
              <div>
                <h3 className="font-bold text-text-primary">Diagnostic Laboratories</h3>
                <p className="text-sm text-text-secondary mt-1">Fulfil lab requests and upload verified results directly to the patient&apos;s Medlud record.</p>
              </div>
            </div>
            <div className="p-6 rounded-2xl bg-background border border-border flex items-start gap-4">
              <Pill className="text-secondary shrink-0 mt-1" size={24} />
              <div>
                <h3 className="font-bold text-text-primary">Partner Pharmacies</h3>
                <p className="text-sm text-text-secondary mt-1">Receive digital prescriptions and coordinate medication fulfilment for patients.</p>
              </div>
            </div>
            <div className="p-6 rounded-2xl bg-background border border-border flex items-start gap-4">
              <Hospital className="text-amber-600 shrink-0 mt-1" size={24} />
              <div>
                <h3 className="font-bold text-text-primary">Hospitals &amp; Clinics</h3>
                <p className="text-sm text-text-secondary mt-1">Receive structured clinical referrals with authorised patient history.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About Medlud */}
      <section id="about" className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center space-y-4">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full">
          <CheckCircle2 size={14} /> HUBLUD Technology Limited
        </span>
        <h2 className="text-3xl font-bold text-text-primary">About Medlud</h2>
        <p className="text-text-secondary max-w-3xl mx-auto leading-relaxed">
          Built by HUBLUD Technology Limited for Nigeria&apos;s healthcare ecosystem, Medlud empowers doctors and nurses
          to establish, manage, and grow their own digital practices while giving patients a single, trusted
          marketplace and permanent medical identity.
        </p>
      </section>

    </div>
  );
}
