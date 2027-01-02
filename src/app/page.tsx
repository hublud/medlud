'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Button } from '@/components/ui/Button';
import {
  Stethoscope,
  ShieldCheck,
  ArrowRight,
  Video,
  Calendar,
  Brain,
  FlaskConical,
  Pill,
  Hospital,
  UserCheck,
  CheckCircle2,
  Sparkles,
  Clock,
  Lock,
} from 'lucide-react';

export default function LandingPage() {
  const router = useRouter();

  // Safety net for older Supabase recovery emails that redirect to the site root
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    const sp = new URLSearchParams(search);
    if (hash.includes('type=recovery') && hash.includes('access_token=')) {
      router.replace(`/reset-password${hash}`);
      return;
    }
    if (sp.get('type') === 'recovery' && (sp.get('token_hash') || sp.get('code'))) {
      router.replace(`/reset-password${search}`);
    }
  }, [router]);

  return (
    <div className="min-h-screen bg-background text-text-primary overflow-x-hidden">
      <PublicNavbar />

      {/* HERO — Clean, Visual & Immediate */}
      <section className="relative pt-24 pb-14 sm:pt-32 sm:pb-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
        {/* Subtle ambient gradient orbs */}
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full bg-primary/10 blur-3xl -z-10" />
        <div className="pointer-events-none absolute top-40 -right-24 w-72 h-72 rounded-full bg-secondary/10 blur-3xl -z-10" />

        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-primary/20 shadow-sm text-primary text-xs font-semibold">
              <Sparkles size={14} /> MDCN &amp; NMCN Verified • AI-Powered
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.08] text-text-primary">
              Healthcare,{' '}
              <span className="text-primary">right where you are.</span>
            </h1>

            <p className="text-base sm:text-lg text-text-secondary max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Book verified doctors and nurses in minutes — or launch your own digital practice with timed consultations, payments, and AI notes.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start pt-1">
              <Link href="/find-doctor" className="w-full sm:w-auto">
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full sm:w-auto min-h-[50px] px-7 text-base shadow-lg shadow-primary/25 flex items-center justify-center gap-2"
                >
                  Find a Doctor <ArrowRight size={18} />
                </Button>
              </Link>
              <Link href="/join" className="w-full sm:w-auto">
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto min-h-[50px] px-7 text-base bg-white border-2 hover:bg-gray-50"
                >
                  Join as Provider
                </Button>
              </Link>
            </div>

            {/* Quiet Trust Strip */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-xs font-medium text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Video size={14} className="text-primary" /> Video, Audio &amp; Chat
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock size={14} className="text-primary" /> Paid &amp; Verified Sessions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock size={14} className="text-primary" /> Timed to Your Booking
              </span>
            </div>
          </div>

          {/* Right Visual Showcase */}
          <div className="lg:col-span-6 relative">
            <div className="relative rounded-3xl bg-white p-2.5 sm:p-3 border border-border shadow-2xl shadow-slate-900/10">
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-100">
                <img
                  src="/hero-doctor-patient.jpg"
                  alt="Verified Medlud doctor consulting with a patient"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent" />

                {/* Floating Live Pill (Top Left) */}
                <div className="absolute top-3 left-3 sm:top-4 sm:left-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md shadow-md text-[11px] sm:text-xs font-semibold text-slate-800">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Live Consultation Ready
                </div>

                {/* Floating Bottom Overlay Cards */}
                <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/75 backdrop-blur-md text-white text-[11px] sm:text-xs font-medium">
                    <ShieldCheck size={14} className="text-emerald-400" /> Verified Professionals
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur-md text-slate-800 text-[11px] sm:text-xs font-semibold shadow-sm">
                    <Brain size={14} className="text-primary" /> AI Clinical Copilot
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* VISUAL 3-STEP STORY */}
      <section id="how-it-works" className="py-14 sm:py-20 bg-white border-y border-border px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-xl mx-auto mb-10 sm:mb-12">
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
              Care in 3 simple steps
            </h2>
            <p className="text-sm sm:text-base text-text-secondary mt-2">
              Fast, transparent, and built around your schedule.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            {[
              {
                step: '01',
                icon: Stethoscope,
                title: 'Pick a verified provider',
                desc: 'Browse MDCN doctors & NMCN nurses by specialty, fee, and availability.',
                accent: 'bg-primary/10 text-primary',
              },
              {
                step: '02',
                icon: Calendar,
                title: 'Book & confirm securely',
                desc: 'Pay online to lock your slot — both of you receive instant email & calendar invites.',
                accent: 'bg-secondary/10 text-secondary',
              },
              {
                step: '03',
                icon: Video,
                title: 'Meet on your timed call',
                desc: 'Join via video, audio, or chat with prescriptions and records saved to your MED ID.',
                accent: 'bg-amber-500/10 text-amber-600',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="relative group p-6 rounded-2xl bg-background border border-border hover:border-primary/40 hover:shadow-md transition-all"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${item.accent}`}>
                    <item.icon size={24} />
                  </div>
                  <span className="text-3xl font-black text-slate-200 group-hover:text-primary/20 transition-colors">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-text-primary">{item.title}</h3>
                <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DUAL AUDIENCE SPLIT — Patients & Professionals */}
      <section id="for-professionals" className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Patients Card */}
          <div className="bg-white rounded-3xl border border-border p-7 sm:p-9 shadow-sm flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary bg-primary/10 px-3 py-1 rounded-full">
                <UserCheck size={14} /> For Patients
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-text-primary leading-tight">
                One trusted home for your health.
              </h2>
              <ul className="space-y-3 text-sm text-text-secondary">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={18} className="text-primary shrink-0" />
                  Verified Nigerian doctors, nurses &amp; midwives
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={18} className="text-primary shrink-0" />
                  One permanent MED ID &amp; lifetime medical record
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={18} className="text-primary shrink-0" />
                  Instant reminders, prescriptions &amp; lab uploads
                </li>
              </ul>
            </div>
            <Link href="/find-doctor" className="w-full sm:w-auto">
              <Button variant="primary" className="w-full sm:w-auto min-h-[46px] px-6 flex items-center justify-center gap-2">
                Browse Providers <ArrowRight size={16} />
              </Button>
            </Link>
          </div>

          {/* Providers Card (High-Contrast Dark Card) */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white rounded-3xl p-7 sm:p-9 shadow-xl flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300 bg-white/10 px-3 py-1 rounded-full">
                <Stethoscope size={14} /> For Doctors &amp; Nurses
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                Run your own digital practice.
              </h2>
              <ul className="space-y-3 text-sm text-slate-200">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                  Set your own pricing, durations &amp; schedule
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                  Share booking links with existing patients
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                  AI Clinical Copilot &amp; automated payouts
                </li>
              </ul>
            </div>
            <Link href="/join" className="w-full sm:w-auto">
              <Button
                variant="outline"
                className="w-full sm:w-auto min-h-[46px] px-6 bg-white text-slate-900 border-white hover:bg-emerald-50 font-semibold flex items-center justify-center gap-2"
              >
                Start Your Practice <ArrowRight size={16} />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* CONNECTED CARE FLOW */}
      <section id="partners" className="py-12 sm:py-16 bg-white border-y border-border px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto text-center space-y-8">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-text-primary">Connected from call to care</h2>
            <p className="text-xs sm:text-sm text-text-secondary mt-1">
              Seamless handoff across diagnostics, pharmacy, and partner hospitals.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {[
              { icon: Video, label: 'Virtual Consult', sub: 'Timed live session', color: 'text-primary bg-primary/10' },
              { icon: FlaskConical, label: 'Lab Diagnostics', sub: 'Verified test results', color: 'text-secondary bg-secondary/10' },
              { icon: Pill, label: 'Prescriptions', sub: 'Partner pharmacies', color: 'text-amber-600 bg-amber-500/10' },
              { icon: Hospital, label: 'Referrals', sub: 'Hospitals & clinics', color: 'text-emerald-700 bg-emerald-500/10' },
            ].map((node) => (
              <div key={node.label} className="p-4 sm:p-5 rounded-2xl bg-background border border-border flex flex-col items-center gap-2.5">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${node.color}`}>
                  <node.icon size={20} />
                </div>
                <div className="text-sm font-bold text-text-primary">{node.label}</div>
                <div className="text-[11px] text-text-secondary">{node.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA & ABOUT */}
      <section id="about" className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto text-center space-y-5">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
            Ready for smarter healthcare?
          </h2>
          <p className="text-sm sm:text-base text-text-secondary max-w-xl mx-auto">
            Join thousands of patients and verified healthcare professionals on Medlud — built by HUBLUD Technology Limited for Nigeria.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link href="/find-doctor" className="w-full sm:w-auto">
              <Button variant="primary" size="lg" className="w-full sm:w-auto min-h-[48px] px-7 flex items-center justify-center gap-2">
                Find a Doctor <ArrowRight size={18} />
              </Button>
            </Link>
            <Link href="/join" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full sm:w-auto min-h-[48px] px-7 bg-white">
                Create Account
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
