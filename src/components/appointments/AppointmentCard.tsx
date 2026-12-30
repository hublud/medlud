import React from 'react';
import Link from 'next/link';
import { Calendar, ChevronRight, Video } from 'lucide-react';

export interface AppointmentCase {
    id: string;
    title: string;
    date: string;
    status: 'PENDING' | 'RESPONDED' | 'COMPLETED' | 'SCHEDULED' | string;
    payment_status?: string;
    symptoms: string;
    doctorName?: string;
    doctor?: { full_name: string };
    created_at?: string;
}

interface AppointmentCardProps {
    data: AppointmentCase;
}

export const AppointmentCard: React.FC<AppointmentCardProps> = ({ data }) => {
    const getStatusColor = (status: string) => {
        switch ((status || '').toUpperCase()) {
            case 'AWAITING_PAYMENT': return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'CONFIRMED': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
            case 'ACTIVE': return 'bg-sky-100 text-sky-800 border-sky-200';
            case 'PENDING': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
            case 'RESPONDED': return 'bg-blue-100 text-blue-700 border-blue-200';
            case 'COMPLETED': return 'bg-green-100 text-green-700 border-green-200';
            case 'SCHEDULED': return 'bg-emerald-100 text-emerald-800 border-emerald-200 font-extrabold';
            default: return 'bg-gray-100 text-gray-700';
        }
    };

    const normalizedStatus = (data.status || '').toUpperCase();
    const normalizedPayment = (data.payment_status || '').toLowerCase();
    const isJoinablePaid =
        !['AWAITING_PAYMENT', 'COMPLETED', 'CANCELLED', 'REFUNDED'].includes(normalizedStatus) &&
        normalizedPayment !== 'unpaid' &&
        (normalizedPayment === 'paid' || ['CONFIRMED', 'SCHEDULED', 'ACTIVE', 'IN_PROGRESS'].includes(normalizedStatus));

    const statusLabel =
        normalizedStatus === 'RESPONDED'
            ? 'doctor / nurse has answered'
            : normalizedStatus === 'SCHEDULED'
            ? 'Scheduled Call'
            : (data.status || 'PENDING').replace(/_/g, ' ');

    return (
        <div className="bg-white rounded-xl border border-border p-4 hover:shadow-md transition-all duration-200 flex flex-col justify-between">
            <Link href={`/dashboard/appointments/${data.id}`} className="block group">
                <div className="flex justify-between items-start mb-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full border ${getStatusColor(data.status)}`}>
                        {statusLabel}
                    </span>
                    <span className="text-xs text-text-secondary flex items-center">
                        <Calendar size={12} className="mr-1" />
                        {new Date(data.date || data.created_at || Date.now()).toLocaleDateString('en-GB')}
                    </span>
                </div>

                <h3 className="text-lg font-bold text-text-primary mb-1 group-hover:text-primary transition-colors">
                    {data.title}
                </h3>

                <p className="text-sm text-text-secondary line-clamp-2 mb-4">
                    {data.symptoms}
                </p>
            </Link>

            <div className="flex items-center justify-between gap-2 text-xs pt-3 border-t border-border">
                <div className="flex items-center text-text-secondary min-w-0 truncate">
                    {data.doctorName || data.doctor?.full_name ? (
                        <span className="font-semibold text-primary truncate">
                            {data.doctor?.full_name
                                ? `doctor / nurse ${data.doctor.full_name.split(' ')[0]}`
                                : data.doctorName}
                        </span>
                    ) : (
                        <span className="italic truncate">
                            {normalizedStatus === 'COMPLETED' ? 'Case Completed' :
                                normalizedStatus === 'RESPONDED' ? 'Response Received' :
                                    normalizedStatus === 'AWAITING_PAYMENT' ? 'Awaiting payment' :
                                        'Waiting for assignment...'}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {isJoinablePaid && (
                        <Link
                            href={`/dashboard/telemedicine/session/${data.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-white font-semibold transition-colors"
                        >
                            <Video size={13} /> Join Session
                        </Link>
                    )}
                    <Link
                        href={`/dashboard/appointments/${data.id}`}
                        className="inline-flex items-center text-primary font-medium hover:underline"
                    >
                        View Details <ChevronRight size={14} className="ml-0.5" />
                    </Link>
                </div>
            </div>
        </div>
    );
};
