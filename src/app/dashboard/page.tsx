'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import {
  Stethoscope,
  HeartHandshake,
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
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function PatientDashboardPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [recent, setRecent] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteInput, setInviteInput] = useState('');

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
        .order('date', { ascending: true });

      const all = data || [];
      const upcomingStatuses = ['pending', 'confirmed', 'scheduled', 'awaiting_payment', 'in_progress'];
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

    // Branded Header Banner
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

    // Patient Info Box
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

    // Consultation History Table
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

    // Footer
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
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6 sm:space-y-8">
        {/* HEADER */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-border shadow-sm">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-3xl font-bold text-text-primary break-words">
              Hello, {patientName} 👋
            </h1>
            <p className="text-xs sm:text-sm text-text-secondary mt-1">
              Your healthcare, consultations and appointments — all in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-[11px] sm:text-xs font-mono font-semibold">
              <ShieldCheck size={14} className="shrink-0" /> MED ID: {medId}
            </span>
            <Link
              href="/dashboard/appointments"
              className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-border text-text-secondary hover:text-primary hover:border-primary/40 transition-colors"
              title="Notifications"
            >
              <Bell size={18} />
            </Link>
            <Link
              href="/dashboard/profile"
              className="flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl border border-border text-sm font-medium text-text-primary hover:border-primary/40 transition-colors"
            >
              <User size={16} className="text-primary" />
              <span>Profile</span>
            </Link>
          </div>
        </header>

        {/* PRIMARY MARKETPLACE ACTION */}
        <section>
          <div className="bg-white rounded-2xl border border-border p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-primary/40 transition-colors">
            <div className="flex items-start gap-3 sm:gap-4 min-w-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Stethoscope size={22} />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-text-primary">Find a Doctor, Nurse, or Specialist</h2>
                <p className="text-xs sm:text-sm text-text-secondary mt-1">
                  Browse verified doctors, nurses, and midwives, compare services, and book a consultation.
                </p>
              </div>
            </div>
            <Link href="/find-doctor" className="shrink-0 w-full sm:w-auto">
              <Button variant="primary" className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-2">
                Find a Provider <ArrowRight size={16} />
              </Button>
            </Link>
          </div>

          <form onSubmit={handleOpenInvite} className="mt-3 bg-white rounded-2xl border border-border p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary shrink-0">
              <Link2 size={16} className="text-primary shrink-0" /> Have a Doctor&apos;s Consultation Link?
            </div>
            <input
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="Paste consultation link or code..."
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <Button type="submit" variant="outline" size="sm" className="shrink-0 min-h-[42px] w-full sm:w-auto">
              Open Link
            </Button>
          </form>
        </section>

        {/* MAIN SECTION: UPCOMING CONSULTATIONS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-text-primary">Upcoming Consultations</h2>
            <Link href="/dashboard/patient/consultations" className="text-sm font-semibold text-primary hover:underline">
              View All
            </Link>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-border p-6 h-32 animate-pulse" />
          ) : upcoming.length === 0 ? (
            <div className="bg-white rounded-2xl border border-border p-8 text-center space-y-3 shadow-sm">
              <Calendar size={36} className="mx-auto text-text-secondary/50" />
              <h3 className="text-base font-bold text-text-primary">
                You don&apos;t have any upcoming consultations yet.
              </h3>
              <p className="text-sm text-text-secondary max-w-md mx-auto">
                Find a verified healthcare professional and book your first consultation.
              </p>
              <div className="pt-2">
                <Link href="/find-doctor">
                  <Button variant="primary" size="sm">Find a Doctor</Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcoming.map((apt) => {
                const isUnpaid =
                  (apt.status || '').toLowerCase() === 'awaiting_payment' ||
                  (apt.payment_status || '').toLowerCase() === 'unpaid';
                return (
                  <div key={apt.id} className="bg-white rounded-2xl border border-border p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-bold text-text-primary text-sm sm:text-base break-words">{apt.title || 'Medical Consultation'}</h3>
                        <p className="text-xs text-text-secondary capitalize mt-0.5 flex flex-wrap items-center gap-1.5">
                          {apt.type === 'video' && <Video size={13} className="text-secondary" />}
                          {apt.type === 'audio' && <Phone size={13} className="text-primary" />}
                          {apt.type === 'chat' && <MessageSquare size={13} className="text-amber-600" />}
                          <span>{apt.type || 'Consultation'}</span>
                          {apt.duration_minutes ? <span>• {apt.duration_minutes} mins</span> : null}
                        </p>
                        {apt.date && (
                          <p className="text-xs text-text-secondary flex items-center gap-1 mt-2">
                            <Clock size={13} className="shrink-0" /> {new Date(apt.date).toLocaleString()}
                          </p>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                          isUnpaid ? 'bg-amber-100 text-amber-800' : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {isUnpaid ? 'Awaiting Payment' : apt.status || 'Confirmed'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border">
                      <Link href={`/dashboard/appointments/${apt.id}`} className="w-full">
                        <Button variant="outline" size="sm" className="w-full min-h-[42px]">
                          View Details
                        </Button>
                      </Link>
                      {isUnpaid ? (
                        <Link href={`/dashboard/appointments/${apt.id}`} className="w-full">
                          <Button variant="primary" size="sm" className="w-full min-h-[42px]">
                            Pay Now
                          </Button>
                        </Link>
                      ) : (
                        <Link href={`/dashboard/telemedicine/session/${apt.id}`} className="w-full">
                          <Button variant="primary" size="sm" className="w-full min-h-[42px]">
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

        {/* SECONDARY SECTION: RECENT CONSULTATIONS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-text-primary">Recent Consultations</h2>
            <Link href="/dashboard/patient/consultations" className="text-sm font-semibold text-primary hover:underline">
              View All
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="bg-white rounded-2xl border border-border p-6 text-sm text-text-secondary text-center">
              Your completed consultations will appear here.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-border divide-y divide-border shadow-sm">
              {recent.map((apt) => (
                <div key={apt.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 size={18} className="text-primary shrink-0" />
                    <div>
                      <div className="text-sm font-bold text-text-primary">{apt.title || 'Completed Consultation'}</div>
                      <div className="text-xs text-text-secondary">
                        {apt.date ? new Date(apt.date).toLocaleDateString() : 'Completed'} • {apt.type || 'Consultation'}
                      </div>
                    </div>
                  </div>
                  <Link href={`/dashboard/appointments/${apt.id}`}>
                    <Button variant="outline" size="sm">View Summary</Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SUPPORTING SECTION: MY HEALTH RECORDS */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-text-primary">My Health Records</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Link href="/dashboard/emr" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
              <FileText size={20} className="text-primary mb-2" />
              <div className="text-sm font-semibold text-text-primary">Medical History</div>
              <div className="text-xs text-text-secondary">Longitudinal record</div>
            </Link>
            <Link href="/dashboard/emr" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
              <Pill size={20} className="text-secondary mb-2" />
              <div className="text-sm font-semibold text-text-primary">Prescriptions</div>
              <div className="text-xs text-text-secondary">Active &amp; past</div>
            </Link>
            <Link href="/dashboard/emr" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
              <FlaskConical size={20} className="text-amber-600 mb-2" />
              <div className="text-sm font-semibold text-text-primary">Lab Results</div>
              <div className="text-xs text-text-secondary">Verified reports</div>
            </Link>
            <Link href="/dashboard/emr" className="bg-white p-4 rounded-2xl border border-border hover:border-primary/40 transition-colors">
              <Scan size={20} className="text-primary mb-2" />
              <div className="text-sm font-semibold text-text-primary">Imaging &amp; Referrals</div>
              <div className="text-xs text-text-secondary">Scans &amp; notes</div>
            </Link>
          </div>

          <div className="pt-2">
            <Button variant="outline" onClick={handleDownloadLifetimeRecord} className="w-full sm:w-auto flex items-center justify-center gap-2 border-primary/30 text-primary hover:bg-primary/5">
              <Download size={16} /> Download Lifetime Medical Record (PDF)
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
