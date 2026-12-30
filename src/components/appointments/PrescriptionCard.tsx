import React from 'react';
import Image from 'next/image';
import { Pill, Download, Printer, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export interface PrescriptionItem {
    medicine: string;
    dosage: string;
    frequency: string;
    duration: string;
}

interface PrescriptionCardProps {
    id?: string;
    doctorName: string;
    date: string;
    items: PrescriptionItem[];
}

export const PrescriptionCard: React.FC<PrescriptionCardProps> = ({ id, doctorName, date, items }) => {
    const handlePrint = () => {
        window.print();
    };

    const cleanDoctorName = (doctorName || 'Medical Officer').replace(/^Dr\.?\s*/i, '');

    return (
        <div className="bg-white rounded-3xl border border-primary/20 overflow-hidden shadow-sm prescription-printable">
            {/* Accent Top Stripe */}
            <div className="h-1.5 bg-gradient-to-r from-emerald-700 via-primary to-teal-500" />

            {/* Header */}
            <div className="bg-white p-5 sm:p-6 border-b border-border/70">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="relative w-14 h-14 rounded-2xl bg-emerald-50 border border-primary/15 p-2 shrink-0">
                            <Image
                                src="/medlud-logo.png"
                                alt="MedLud Logo"
                                width={56}
                                height={56}
                                className="w-full h-full object-contain"
                            />
                        </div>
                        <div>
                            <h1 className="text-lg sm:text-xl font-extrabold text-text-primary leading-tight">
                                Medlud Health
                            </h1>
                            <p className="text-[11px] text-primary font-semibold tracking-wide uppercase mt-0.5">
                                Verified Electronic Prescription
                            </p>
                            <p className="text-xs text-text-secondary mt-0.5 flex items-center gap-1">
                                <ShieldCheck size={12} className="text-primary" /> www.medlud.com
                            </p>
                        </div>
                    </div>

                    <div className="sm:text-right bg-gray-50 sm:bg-transparent p-3 sm:p-0 rounded-2xl border border-border/60 sm:border-0">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold uppercase tracking-wider mb-1.5">
                            E-Prescription
                        </span>
                        <p className="text-sm font-bold text-text-primary">Dr. {cleanDoctorName}</p>
                        <p className="text-xs text-text-secondary">
                            {new Date(date).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            })}
                        </p>
                        <p className="font-mono text-[10px] text-slate-500 mt-1">
                            RX ID: #{id ? id.slice(0, 8).toUpperCase() : 'PENDING'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Table Content */}
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[460px]">
                    <thead className="bg-gray-50/90 text-text-secondary text-[11px] uppercase tracking-wider font-bold border-b border-border/70">
                        <tr>
                            <th className="px-5 py-3.5">Medication</th>
                            <th className="px-5 py-3.5">Dosage</th>
                            <th className="px-5 py-3.5">Frequency</th>
                            <th className="px-5 py-3.5 text-right">Duration</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                        {items.map((item, index) => (
                            <tr key={index} className="hover:bg-emerald-50/30 transition-colors">
                                <td className="px-5 py-4 font-bold text-text-primary">
                                    <div className="flex items-center gap-2.5">
                                        <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                            <Pill size={15} />
                                        </span>
                                        <span>{item.medicine}</span>
                                    </div>
                                </td>
                                <td className="px-5 py-4 text-text-secondary font-medium">{item.dosage}</td>
                                <td className="px-5 py-4 text-text-secondary">{item.frequency}</td>
                                <td className="px-5 py-4 text-right text-text-primary font-semibold">
                                    <span className="inline-block px-2.5 py-1 rounded-lg bg-gray-100 text-xs font-semibold">
                                        {item.duration}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Footer / Actions */}
            <div className="bg-gray-50/80 px-5 py-4 border-t border-border/70 flex flex-wrap justify-end gap-2.5 no-print">
                <Button variant="outline" size="sm" onClick={handlePrint} className="rounded-xl flex items-center gap-1.5">
                    <Printer size={15} /> Print E-Copy
                </Button>
                <Button variant="primary" size="sm" onClick={handlePrint} className="rounded-xl flex items-center gap-1.5 shadow-sm shadow-primary/20">
                    <Download size={15} /> Download PDF
                </Button>
            </div>

            <style jsx global>{`
                @media print {
                    .no-print { display: none !important; }
                    body * { visibility: hidden; }
                    .prescription-printable, .prescription-printable * { visibility: visible; }
                    .prescription-printable {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                        border: none !important;
                        box-shadow: none !important;
                    }
                }
            `}</style>
        </div>
    );
};
