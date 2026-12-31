'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import {
  Stethoscope,
  Calendar,
  Clock,
  Video,
  Phone,
  MessageSquare,
  Bell,
  User,
  FileText,
  Pill,
  FlaskConical,
  Scan,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Link2,
  Download,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { formatAppointmentDateTime } from '@/utils/dateUtils';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function PatientDashboardPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [recent, setRecent] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteInput, setInviteInput] = useState('');
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const paymentVerifyRef = React.useRef(false);

  // Fallback: if Paystack redirects back to /dashboard with reference/trxref, verify and send client straight to the paid session
  useEffect(() => {
    if (typeof window === 'undefined' || paymentVerifyRef.current) return;
    const urlParams = new URLSearchParams(window.location.search);
    const txRef = urlParams.get('trxref') || urlParams.get('reference') || urlParams.get('tx_ref');
    if (!txRef) return;

    paymentVerifyRef.current = true;
    setVerifyingPayment(true);
    (async () => {
      try {
        const res = await fetch('/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference: txRef }),
        });
        const data = await res.json();
        const targetId = data?.appointment_id || data?.consultation_id;
        if (res.ok && targetId) {
          router.replace(`/dashboard/telemedicine/session/${targetId}`);
          return;
        }
        window.history.replaceState({}, '', '/dashboard');
      } catch (err) {
        console.error('Dashboard fallback payment verify error:', err);
      } finally {
        setVerifyingPayment(false);
      }
    })();
  }, [router]);

  const handleOpenInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inviteInput.trim();
    if (!raw) return;
    const match = raw.match(/\/c\/([a-zA-Z0-9_-]+)/);
    const token = match ? match[1] : raw;
    router.push(`/c/${token}`);
  };

  useEffect(() => {
    const loadConsultations = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      const { data } = await (supabase as any)
        .from('appointments')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });

      const all = data || [];
      const upcomingStatuses = ['pending', 'confirmed', 'scheduled', 'awaiting_payment', 'in_progress', 'active'];
      const completedStatuses = ['completed'];

      setUpcoming(all.filter((a: any) => upcomingStatuses.includes((a.status || '').toLowerCase())));
      setRecent(
        all
          .filter((a: any) => completedStatuses.includes((a.status || '').toLowerCase()))
          .slice(0, 5)
      );
      setLoading(false);
    };

    loadConsultations();
  }, [user]);

  const patientName = profile?.first_name || profile?.full_name?.split(' ')[0] || 'Patient';
  const medId = (profile as any)?.med_id || 'PENDING';

  const handleDownloadLifetimeRecord = () => {
    const doc = new jsPDF();

    doc.setFillColor(27, 142, 90);
    doc.rect(0, 0, 210, 34, 'F');
    doc.setFillColor(212, 175, 55);
    doc.rect(0, 34, 210, 2.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('MEDLUD', 14, 17);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('Empowering Healthcare Through Intelligence  |  medlud.com', 14, 25);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LIFETIME MEDICAL RECORD', 196, 17, { align: 'right' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`MED ID: ${medId}`, 196, 25, { align: 'right' });

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, 44, 182, 60, 3, 3, 'FD');

    const p: any = profile || {};
    const allergies = Array.isArray(p.allergies) ? p.allergies.join(', ') : p.allergies || 'None reported';
    const conditions = Array.isArray(p.chronic_conditions) ? p.chronic_conditions.join(', ') : p.chronic_conditions || 'None reported';
    const medications = Array.isArray(p.current_medications) ? p.current_medications.join(', ') : p.current_medications || 'None reported';
    const ecName = p.emergency_contact_name || 'N/A';
    const ecRel = p.emergency_contact_relationship || 'N/A';
    const ecPhone = p.emergency_contact_phone || 'N/A';

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`Patient: ${p.full_name || patientName}`, 20, 53);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Email: ${p.email || user?.email || 'N/A'}`, 20, 60);
    doc.text(`Blood Group: ${p.blood_group || 'N/A'}   |   Genotype: ${p.genotype || 'N/A'}`, 20, 67);
    doc.text(`Allergies: ${allergies}`, 20, 74);
    doc.text(`Conditions: ${conditions}`, 20, 81);
    doc.text(`Medications: ${medications}`, 20, 88);
    doc.text(`Emergency Contact: ${ecName} (${ecRel}) — ${ecPhone}`, 20, 95);

    doc.text(`Permanent ID: MED ID: ${medId}`, 130, 53);
    doc.text(`Gender: ${p.gender || 'N/A'}`, 130, 60);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 130, 67);

    const allConsults = [...upcoming, ...recent];
    autoTable(doc, {
      startY: 112,
      head: [['#', 'Consultation', 'Type', 'Date', 'Status']],
      body:
        allConsults.length === 0
          ? [['-', 'No consultations recorded yet', '-', '-', '-']]
          : allConsults.map((c, idx) => [
              String(idx + 1),
              c.title || 'Medical Consultation',
              (c.type || 'N/A').toUpperCase(),
              c.date ? new Date(c.date).toLocaleDateString() : 'N/A',
              (c.status || 'Confirmed').toUpperCase(),
            ]),
      headStyles: { fillColor: [27, 142, 90], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      styles: { fontSize: 9, cellPadding: 3.5 },
    });

    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Medlud Confidential Medical Record  •  MED ID: ${medId}  •  Page ${i} of ${pageCount}`,
        105,
        287,
        { align: 'center' }
      );
    }

    doc.save(`Medlud-Lifetime-Record-${medId}.pdf`);
  };

  return (
    <div className="min-h-screen bg-background pb-20 overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-7">
        {verifyingPayment && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 text-sm font-medium flex items-center gap-2.5">
            <span className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin shrink-0" />
            Confirming your payment and opening your consultation session...
          </div>
        )}
        {/* HERO WELCOME BANNER */}
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-primary to-teal-600 text-white p-6 sm:p-8 shadow-lg shadow-primary/15">
          <div className="pointer-events-none absolute -top-16 -right-16 w-72 h-72 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/4 w-64 h-64 rounded-full bg-emerald-300/15 blur-3xl" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-emerald-50 text-[11px] font-mono font-semibold border border-white/20">
                <ShieldCheck size={13} /> MED ID: {medId}
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight pt-1">
                Hello, {patientName}
              </h1>
              <p className="text-sm text-emerald-50/90 max-w-lg">
                Your verified healthcare consultations, prescriptions, and lifetime medical records — all in one place.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/dashboard/appointments"
                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/20 text-white transition-colors"
                title="Appointments & Notifications"
              >
                <Bell size={18} />
              </Link>
              <Link
                href="/dashboard/profile"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-primary text-sm font-bold shadow-sm hover:bg-emerald-50 transition-colors"
              >
                <User size={16} />
                <span>Profile</span>
              </Link>
            </div>
          </div>

          {/* Mini KPI Strip */}
          <div className="relative z-10 grid grid-cols-3 gap-3 mt-6 pt-5 border-t border-white/20">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-100/80 font-semibold">Upcoming</p>
              <p className="text-xl sm:text-2xl font-extrabold mt-0.5">{upcoming.length}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-100/80 font-semibold">Completed</p>
              <p className="text-xl sm:text-2xl font-extrabold mt-0.5">{recent.length}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-100/80 font-semibold">Health Record</p>
              <p className="text-sm sm:text-base font-bold mt-1 inline-flex items-center gap-1">
                <CheckCircle2 size={15} className="text-emerald-200" /> Active
              </p>
            </div>
          </div>
        </header>

        {/* PRIMARY ACTIONS */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-border p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-primary/40 hover:shadow-md transition-all">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Stethoscope size={24} />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-primary mb-0.5">
                  <Sparkles size={11} /> Instant Booking
                </span>
                <h2 className="text-base sm:text-lg font-bold text-text-primary">
                  Find a Doctor, Nurse, or Midwife
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary mt-1">
                  Compare verified providers by speciality, fee, and consultation mode.
                </p>
              </div>
            </div>
            <Link href="/find-doctor" className="shrink-0 w-full sm:w-auto">
              <Button
                variant="primary"
                className="w-full sm:w-auto rounded-xl min-h-[44px] px-5 flex items-center justify-center gap-2 shadow-sm shadow-primary/20"
              >
                Browse <ArrowRight size={16} />
              </Button>
            </Link>
          </div>

          <form
            onSubmit={handleOpenInvite}
            className="lg:col-span-5 bg-white rounded-3xl border border-border p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-secondary">
              <Link2 size={15} className="text-primary shrink-0" />
              Have a Consultation Link?
            </div>
            <div className="flex gap-2">
              <input
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste link or code..."
                className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl border border-border bg-gray-50/70 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
              />
              <Button type="submit" variant="outline" size="sm" className="shrink-0 rounded-xl min-h-[42px] px-4">
                Open
              </Button>
            </div>
          </form>
        </section>

        {/* UPCOMING CONSULTATIONS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-text-primary tracking-tight">Upcoming Consultations</h2>
            <Link
              href="/dashboard/patient/consultations"
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              View All <ChevronRight size={15} />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <div key={i} className="bg-white rounded-2xl border border-border p-6 h-40 animate-pulse" />
              ))}
            </div>
          ) : upcoming.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-border p-10 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <Calendar size={26} />
              </div>
              <h3 className="text-base font-bold text-text-primary">
                No upcoming consultations yet
              </h3>
              <p className="text-sm text-text-secondary max-w-md mx-auto">
                Find a verified healthcare professional and book your first video, audio, or chat consultation.
              </p>
              <div className="pt-2">
                <Link href="/find-doctor">
                  <Button variant="primary" size="sm" className="rounded-xl px-5">
                    Find a Doctor
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcoming.map((apt) => {
                const isUnpaid =
                  (apt.status || '').toLowerCase() === 'awaiting_payment' ||
                  (apt.payment_status || '').toLowerCase() === 'unpaid';
                const mode = (apt.type || '').toLowerCase();
                return (
                  <div
                    key={apt.id}
                    className="bg-white rounded-2xl border border-border hover:border-primary/40 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            mode === 'video'
                              ? 'bg-sky-50 text-sky-700'
                              : mode === 'audio'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {mode === 'video' ? (
                            <Video size={18} />
                          ) : mode === 'audio' ? (
                            <Phone size={18} />
                          ) : (
                            <MessageSquare size={18} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-text-primary text-sm sm:text-base break-words">
                            {apt.title || 'Medical Consultation'}
                          </h3>
                          <p className="text-xs text-text-secondary capitalize mt-0.5">
                            {apt.type || 'Consultation'}
                            {apt.duration_minutes ? ` • ${apt.duration_minutes} mins` : ''}
                          </p>
                          {apt.date && (
                            <p className="text-xs text-text-secondary flex items-center gap-1 mt-1.5">
                              <Clock size={12} className="shrink-0" /> {formatAppointmentDateTime(apt.date)}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                          isUnpaid
                            ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                        }`}
                      >
                        {isUnpaid ? 'Awaiting Payment' : apt.status || 'Confirmed'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border">
                      <Link href={`/dashboard/appointments/${apt.id}`} className="w-full">
                        <Button variant="outline" size="sm" className="w-full rounded-xl min-h-[40px]">
                          View Details
                        </Button>
                      </Link>
                      {isUnpaid ? (
                        <Link href={`/dashboard/appointments/${apt.id}`} className="w-full">
                          <Button variant="primary" size="sm" className="w-full rounded-xl min-h-[40px]">
                            Pay Now
                          </Button>
                        </Link>
                      ) : (
                        <Link href={`/dashboard/telemedicine/session/${apt.id}`} className="w-full">
                          <Button variant="primary" size="sm" className="w-full rounded-xl min-h-[40px]">
                            Join Session
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RECENT CONSULTATIONS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-text-primary tracking-tight">Recent Consultations</h2>
            <Link
              href="/dashboard/patient/consultations"
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              View All <ChevronRight size={15} />
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="bg-white rounded-2xl border border-border p-6 text-sm text-text-secondary text-center">
              Your completed consultations and visit summaries will appear here.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-border divide-y divide-border shadow-sm overflow-hidden">
              {recent.map((apt) => (
                <div
                  key={apt.id}
                  className="p-4 flex items-center justify-between gap-4 hover:bg-gray-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-primary flex items-center justify-center shrink-0">
                      <CheckCircle2 size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-text-primary truncate">
                        {apt.title || 'Completed Consultation'}
                      </div>
                      <div className="text-xs text-text-secondary">
                        {apt.date ? new Date(apt.date).toLocaleDateString() : 'Completed'} •{' '}
                        <span className="capitalize">{apt.type || 'Consultation'}</span>
                      </div>
                    </div>
                  </div>
                  <Link href={`/dashboard/appointments/${apt.id}`} className="shrink-0">
                    <Button variant="outline" size="sm" className="rounded-xl">
                      View Summary
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* MY HEALTH RECORDS */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-text-primary tracking-tight">My Health Records</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadLifetimeRecord}
              className="w-full sm:w-auto rounded-xl flex items-center justify-center gap-2 border-primary/30 text-primary hover:bg-primary/5"
            >
              <Download size={15} /> Download Lifetime Record (PDF)
            </Button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              {
                title: 'Medical History',
                sub: 'Longitudinal record',
                icon: FileText,
                color: 'bg-emerald-50 text-primary',
                href: '/dashboard/emr?filter=ALL',
              },
              {
                title: 'Prescriptions',
                sub: 'Active & past meds',
                icon: Pill,
                color: 'bg-sky-50 text-sky-700',
                href: '/dashboard/emr?filter=PRESCRIPTION',
              },
              {
                title: 'Lab Results',
                sub: 'Verified test reports',
                icon: FlaskConical,
                color: 'bg-amber-50 text-amber-700',
                href: '/dashboard/emr?filter=LAB',
              },
              {
                title: 'Imaging & Referrals',
                sub: 'Scans & clinic notes',
                icon: Scan,
                color: 'bg-teal-50 text-teal-700',
                href: '/dashboard/emr?filter=REFERRAL',
              },
            ].map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="group bg-white p-4 sm:p-5 rounded-2xl border border-border hover:border-primary/40 hover:shadow-md transition-all"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${item.color} group-hover:scale-105 transition-transform`}>
                  <item.icon size={20} />
                </div>
                <div className="text-sm font-bold text-text-primary group-hover:text-primary transition-colors">
                  {item.title}
                </div>
                <div className="text-xs text-text-secondary mt-0.5">{item.sub}</div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
