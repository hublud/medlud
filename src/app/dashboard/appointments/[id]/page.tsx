'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, User, MessageSquare, Send, Loader2, Clock, Activity, FileText, AlertCircle, ShieldCheck, Stethoscope, CheckCircle, Image as ImageIcon, Hospital, Phone, Video, Calendar, Sparkles, Pill, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PrescriptionCard } from '@/components/appointments/PrescriptionCard';
import { UploadResultModal } from '@/components/appointments/UploadResultModal';
import Link from 'next/link';
import { ChatMessage, Appointment, Prescription } from '@/types/appointment';
import { ChatBubble } from '@/components/shared/ChatBubble';
import { supabase } from '@/lib/supabase';
import { notifyNewResponse } from '@/lib/notifications';
import { formatAppointmentDateTime } from '@/utils/dateUtils';

export default function AppointmentDetailsPage() {
    const params = useParams();
    const router = useRouter();
    const [appointment, setAppointment] = useState<Appointment | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
    const [replyText, setReplyText] = useState('');
    const [loading, setLoading] = useState(true);
    const [verifyingPayment, setVerifyingPayment] = useState(false);
    const [paymentBanner, setPaymentBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [retryingPayment, setRetryingPayment] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const userRef = useRef<string | null>(null);
    const verifiedRef = useRef(false);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        if (params.id) {
            fetchAppointmentDetails(params.id as string);

            // Subscribe to new messages
            const channel = supabase
                .channel(`patient_appointment_chat:${params.id}`)
                .on(
                    'postgres_changes',
                    { event: 'INSERT', schema: 'public', table: 'messages', filter: `appointment_id=eq.${params.id}` },
                    (payload) => {
                        const newMsg = payload.new as ChatMessage;
                        setMessages(prev => {
                            if (prev.find(m => m.id === newMsg.id)) return prev;
                            // Clean up any optimistic version of this same message
                            const filtered = prev.filter(m => !(m.id.startsWith('temp-') && m.content === newMsg.content));
                            return [...filtered, newMsg];
                        });
                    }
                )
                .on(
                    'postgres_changes',
                    { event: 'UPDATE', schema: 'public', table: 'appointments', filter: `id=eq.${params.id}` },
                    (payload) => {
                        // Refresh appointment if status changes (e.g. to RESPONDED)
                        fetchAppointmentDetails(params.id as string);
                    }
                )
                .subscribe();

            return () => {
                supabase.removeChannel(channel);
            };
        }
    }, [params.id]);

    // Determine if consultation is expired
const isConsultationExpired = () => {
    if (!appointment) return false;
    const status = (appointment.status || '').toLowerCase();
    const type = (appointment.type || '').toLowerCase();
    
    // Check if status explicitly says expired
    if (status === 'expired') return true;
    
    // Check if consultation type is video/audio/voice and status is not active/completed
    // and the appointment date has passed
    const appointmentDate = appointment.date ? new Date(appointment.date) : null;
    const now = new Date();
    
    if (appointmentDate && type === 'video' && status !== 'completed' && status !== 'responded') {
        return appointmentDate < now;
    }
    if (appointmentDate && type === 'audio' && status !== 'completed' && status !== 'responded') {
        return appointmentDate < now;
    }
    if (appointmentDate && type === 'voice' && status !== 'completed' && status !== 'responded') {
        return appointmentDate < now;
    }
    
    return false;
};

const getExpirationStatus = () => {
    if (!appointment) return null;
    const status = (appointment.status || '').toLowerCase();
    const type = (appointment.type || '').toLowerCase();
    
    if (status === 'expired' || (isConsultationExpired() && type !== 'chat')) {
        return (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 animate-shake">
                <div className="flex items-start gap-3">
                    <AlertCircle size={24} className="text-red-500 flex-shrink-0" />
                    <div>
                        <h3 className="font-bold text-red-800">Consultation Expired</h3>
                        <p className="text-red-700 text-sm">
                            This consultation session has expired. The scheduled time has passed 
                            and the session is no longer active.
                        </p>
                    </div>
                </div>
            </div>
        );
    }
    
    return null;
};

    // Auto-verify Paystack payment when returning from checkout
    useEffect(() => {
        if (typeof window === 'undefined' || !params.id || verifiedRef.current) return;
        const urlParams = new URLSearchParams(window.location.search);
        const txRef = urlParams.get('tx_ref') || urlParams.get('reference') || urlParams.get('trxref');
        const paymentFlag = urlParams.get('payment');
        const flwStatus = urlParams.get('status');

        if (!txRef || (paymentFlag !== 'verify' && flwStatus !== 'successful' && !urlParams.has('trxref') && !urlParams.has('reference'))) return;

        verifiedRef.current = true;
        setVerifyingPayment(true);
        (async () => {
            try {
                const res = await fetch('/api/payments/verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ reference: txRef }),
                });
                const data = await res.json();
                if (!res.ok) {
                    setPaymentBanner({
                        type: 'error',
                        text: data.error || 'We could not confirm your payment yet. If you were debited, please wait a moment and refresh.',
                    });
                } else {
                    setPaymentBanner({
                        type: 'success',
                        text: 'Payment confirmed! Taking you to your consultation session...',
                    });
                    await fetchAppointmentDetails(params.id as string, true);
                    // Clean query params and take client directly to the paid session room
                    window.history.replaceState({}, '', `/dashboard/appointments/${params.id}`);
                    setTimeout(() => {
                        router.replace(`/dashboard/telemedicine/session/${params.id}`);
                    }, 1200);
                }
            } catch {
                setPaymentBanner({
                    type: 'error',
                    text: 'Network error while verifying payment. Please refresh this page.',
                });
            } finally {
                setVerifyingPayment(false);
            }
        })();
    }, [params.id]);

    const handleCompletePayment = async () => {
        if (!appointment) return;
        setRetryingPayment(true);
        setPaymentBanner(null);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch('/api/payments/initialize', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
                },
                body: JSON.stringify({
                    email: session?.user?.email,
                    purpose: 'appointment_payment',
                    redirect_path: `/dashboard/telemedicine/session/${appointment.id}?payment=verify`,
                    metadata: {
                        user_id: session?.user?.id,
                        appointment_id: appointment.id,
                        provider_id: appointment.doctor_id,
                    },
                }),
            });
            const data = await res.json();
            const checkoutUrl = data?.authorization_url || data?.link;
            if (!res.ok || !checkoutUrl) {
                throw new Error(data?.error || 'Could not initialize payment gateway');
            }
            window.location.href = checkoutUrl;
        } catch (err: any) {
            setPaymentBanner({ type: 'error', text: err.message || 'Payment initialization failed.' });
            setRetryingPayment(false);
        }
    };

    const fetchAppointmentDetails = async (id: string, isSilent = false) => {
        try {
            if (!isSilent) setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            userRef.current = user?.id || null;

            // Fetch Appointment - Use maybeSingle to avoid PGRST116 if 0 or >1 rows (though id should be unique)
            const { data: aptData, error: aptError } = await supabase
                .from('appointments')
                .select('*')
                .eq('id', id)
                .maybeSingle();

            if (aptError) {
                console.error('Fetch error details (apt):', JSON.stringify(aptError, null, 2));
                throw aptError;
            }

            if (!aptData) {
                console.warn('Appointment not found');
                setAppointment(null);
                setLoading(false);
                return;
            }

            // If we have an appointment and a doctor_id, fetch the doctor profile separately
            let appointmentWithDoctor = { ...aptData };
            if (aptData.doctor_id) {
                const { data: docData, error: docError } = await supabase
                    .from('profiles')
                    .select('full_name, role')
                    .eq('id', aptData.doctor_id)
                    .maybeSingle();

                if (docData) {
                    (appointmentWithDoctor as any).doctor = docData as any;
                }
                if (docError) {
                    console.error('Doctor fetch error:', JSON.stringify(docError, null, 2));
                }
            }

            setAppointment(appointmentWithDoctor as any);

            // Fetch Messages
            const { data: msgData, error: msgError } = await supabase
                .from('messages')
                .select('*')
                .eq('appointment_id', id)
                .order('created_at', { ascending: true });

            if (msgError) console.error('Messages error:', JSON.stringify(msgError, null, 2));
            setMessages(msgData as any || []);

            // Fetch Prescriptions
            const { data: rxData, error: rxError } = await supabase
                .from('prescriptions')
                .select('*')
                .eq('appointment_id', id);

            if (rxError) console.error('Prescriptions error:', JSON.stringify(rxError, null, 2));
            setPrescriptions(rxData as any || []);

            // Fetch Referral Requests, Uploaded Results & Call Summary for this appointment
            fetchReferrals(id);
            fetchUploadedResults(id);
            fetchCallSummary(id);

        } catch (error: any) {
            console.error('Error fetching appointment (catch):', JSON.stringify(error, null, 2));
        } finally {
            setLoading(false);
        }
    };

    const [referrals, setReferrals] = useState<any[]>([]);
    const [uploadedResults, setUploadedResults] = useState<any[]>([]);
    const [callSummary, setCallSummary] = useState<any>(null);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [selectedReferralId, setSelectedReferralId] = useState<string | undefined>(undefined);

    const fetchCallSummary = async (aptId: string) => {
        try {
            const { data } = await (supabase as any)
                .from('telemedicine_calls')
                .select('id, provider_notes, ai_summary, status, created_at')
                .eq('id', aptId)
                .maybeSingle();
            setCallSummary(data || null);
        } catch (err) {
            console.warn('Could not load telemedicine call summary:', err);
        }
    };

    const fetchUploadedResults = async (aptId: string) => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data } = await (supabase as any)
                .from('uploaded_medical_results')
                .select(`
                    *,
                    referral_request:referral_requests(
                        id,
                        appointment_id,
                        request_type,
                        facility:facilities(name)
                    )
                `)
                .eq('patient_id', user.id)
                .order('created_at', { ascending: false });

            const filtered = (data || []).filter(
                (r: any) => !r.referral_request_id || r.referral_request?.appointment_id === aptId
            );
            setUploadedResults(filtered);
        } catch (err) {
            console.error('Error fetching uploaded medical results:', err);
        }
    };

    const fetchReferrals = async (aptId: string) => {
        try {
            const { data } = await (supabase as any)
                .from('referral_requests')
                .select(`
                    *,
                    facility:facilities(name, partner_status, accreditation_status)
                `)
                .eq('appointment_id', aptId)
                .eq('status', 'pending');
            setReferrals(data || []);
        } catch (err) {
            console.error('Error fetching case referrals:', err);
        }
    };

    const [uploading, setUploading] = useState(false);

    const handleSendReply = async (imageUrl?: string) => {
        if ((!replyText.trim() && !imageUrl) || !appointment || !userRef.current) return;

        const optimisticMsg: ChatMessage = {
            id: `temp-${Date.now()}`,
            appointment_id: appointment.id,
            sender_id: userRef.current,
            role: 'USER',
            content: replyText,
            image_url: imageUrl,
            created_at: new Date().toISOString()
        };

        setMessages(prev => [...prev, optimisticMsg]);
        const textToSend = replyText;
        setReplyText('');

        try {
            const { error } = await supabase
                .from('messages')
                .insert({
                    appointment_id: appointment.id,
                    sender_id: userRef.current,
                    role: 'USER',
                    content: textToSend,
                    image_url: imageUrl
                });

            if (error) {
                setMessages(prev => prev.filter(m => m.id !== optimisticMsg.id));
                throw error;
            }

            // Trigger notification to doctor (Server Action)
            notifyNewResponse(appointment.id, 'USER', textToSend || 'Sent an image');

        } catch (error) {
            console.error('Error sending reply:', error);
            alert('Failed to send message.');
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !appointment || !userRef.current) return;

        // Simple validation
        if (!file.type.startsWith('image/')) {
            alert('Please upload an image file (PNG, JPG, etc)');
            return;
        }

        try {
            setUploading(true);
            const fileExt = file.name.split('.').pop();
            const fileName = `${Date.now()}.${fileExt}`;
            const filePath = `${userRef.current}/${fileName}`;

            console.log('Uploading to:', filePath);

            const { error: uploadError } = await supabase.storage
                .from('lab-results')
                .upload(filePath, file, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (uploadError) {
                console.error('Storage upload error:', uploadError);
                throw uploadError;
            }

            // Get Public URL
            const { data: urlData } = supabase.storage
                .from('lab-results')
                .getPublicUrl(filePath);

            if (!urlData?.publicUrl) {
                throw new Error('Could not generate public URL');
            }

            console.log('Generated Public URL:', urlData.publicUrl);

            // Send as message
            await handleSendReply(urlData.publicUrl);

        } catch (error: any) {
            console.error('Full upload error context:', error);
            if (error.message?.includes('bucket not found')) {
                alert('❌ Error: The "lab-results" storage bucket was not found. Please create it in your Supabase Dashboard (Storage tab).');
            } else if (error.status === 403 || error.message?.includes('Permission denied')) {
                alert('❌ Permission Denied: Please ensure you have run the latest SQL migration for storage policies.');
            } else {
                alert(`❌ Upload failed: ${error.message || 'Unknown error'}`);
            }
        } finally {
            setUploading(false);
        }
    };

    const getStatusColor = (status: string) => {
        switch ((status || '').toUpperCase()) {
            case 'AWAITING_PAYMENT': return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'CONFIRMED': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
            case 'ACTIVE': return 'bg-sky-100 text-sky-800 border-sky-200';
            case 'PENDING': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
            case 'RESPONDED': return 'bg-blue-100 text-blue-700 border-blue-200';
            case 'COMPLETED': return 'bg-green-100 text-green-700 border-green-200';
            default: return 'bg-gray-100 text-gray-700 border-gray-200';
        }
    };

    const formatStatusLabel = (status: string) =>
        (status || 'PENDING').replace(/_/g, ' ').toUpperCase();

    const getDoctorName = () => {
        if (appointment?.doctor) {
            const doc = appointment.doctor as any;
            if (doc.full_name) {
                const name = doc.full_name;
                // Add prefix based on role if not already present
                if (doc.role === 'doctor' && !name.toLowerCase().startsWith('dr')) {
                    const parts = name.split(' ');
                    // Use last name for formal address if available, or just the name
                    // User asked for "like Dr James" which implies first name, but usually it's Dr Lastname.
                    // However, users example "Dr James" suggests First Name.
                    // Let's stick to "Dr. [First Name]" as requested.
                    return `Dr. ${parts[0]}`;
                }
                if (doc.role === 'nurse' || doc.role === 'nurse-assistant') {
                    const parts = name.split(' ');
                    return `Nurse ${parts[0]}`;
                }
                return name;
            }
            return 'Medical Staff';
        }
        return 'Medical Staff';
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <Loader2 className="animate-spin text-primary" size={32} />
            </div>
        );
    }

    if (!appointment) return (
        <div className="min-h-screen flex flex-col items-center justify-center p-8 text-center bg-gray-50">
            <div className="bg-red-50 p-4 rounded-full mb-4">
                <AlertCircle size={32} className="text-red-500" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Case Not Found</h2>
            <p className="text-gray-500 mb-6 max-w-xs">We couldn't retrieve the details for this consultation. It may have been deleted or moved.</p>
            <Link href="/dashboard/appointments">
                <Button variant="outline">Back to My Appointments</Button>
            </Link>
        </div>
    );

    const isWaiting = !appointment.doctor_id;
    const consultationType = (appointment.type || '').toLowerCase();
    const isChatConsultation = consultationType === 'chat';
    const isVideoCall = consultationType === 'video';
    const isAudioCall = consultationType === 'audio' || consultationType === 'voice';

    let parsedAiSummary: any = null;
    if (callSummary?.ai_summary) {
        try {
            parsedAiSummary = typeof callSummary.ai_summary === 'string'
                ? JSON.parse(callSummary.ai_summary)
                : callSummary.ai_summary;
        } catch {
            parsedAiSummary = null;
        }
    }
    const doctorNotesText = callSummary?.provider_notes || appointment.doctor_response || null;

    return (
        <div className="min-h-screen bg-gray-50/50 pb-20 animate-in fade-in duration-500">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">

                {/* Header Navigation */}
                <div className="flex items-center justify-between">
                    <Link
                        href={
                            appointment?.doctor_id
                                ? ['nurse', 'nurse-assistant', 'midwife'].includes((appointment.doctor as any)?.role || '')
                                    ? '/dashboard/nurse'
                                    : '/dashboard/doctor'
                                : appointment?.user_id
                                ? '/dashboard/patient'
                                : '/dashboard/appointments'
                        }
                        className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-primary transition-colors group"
                    >
                        <ArrowLeft size={16} className="mr-1 group-hover:-translate-x-1 transition-transform" />
                        Back to Cases
                    </Link>
                    <div className="flex items-center gap-2">
                        {appointment.status === 'PENDING' && appointment.doctor_id ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border bg-blue-100 text-blue-700 border-blue-200">
                                CONNECTED
                            </span>
                        ) : (
                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${getStatusColor(appointment.status || '')}`}>
                                {formatStatusLabel(appointment.status || '')}
                            </span>
                        )}
                    </div>
                </div>

                {/* Payment Verification & Unpaid Gate */}
                {(verifyingPayment || paymentBanner) && (
                    <div
                        className={`rounded-2xl p-4 border text-sm flex items-center gap-3 ${
                            verifyingPayment
                                ? 'bg-blue-50 border-blue-200 text-blue-800'
                                : paymentBanner?.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                    >
                        {verifyingPayment && <Loader2 size={18} className="animate-spin shrink-0" />}
                        {!verifyingPayment && paymentBanner?.type === 'success' && <CheckCircle size={18} className="shrink-0" />}
                        {!verifyingPayment && paymentBanner?.type === 'error' && <AlertCircle size={18} className="shrink-0" />}
                        <span className="font-medium">
                            {verifyingPayment ? 'Confirming your payment with Paystack...' : paymentBanner?.text}
                        </span>
                    </div>
                )}

                {((appointment as any).status?.toLowerCase() === 'awaiting_payment' ||
                    (appointment as any).payment_status?.toLowerCase() === 'unpaid') && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <h2 className="text-base sm:text-lg font-bold text-amber-900">Payment Required to Start Session</h2>
                            <p className="text-xs sm:text-sm text-amber-800">
                                Your consultation is reserved and will be confirmed as soon as payment of{' '}
                                <strong>₦{Number((appointment as any).agreed_price_ngn || 0).toLocaleString()}</strong> is verified.
                            </p>
                        </div>
                        <Button
                            variant="primary"
                            onClick={handleCompletePayment}
                            disabled={retryingPayment}
                            className="w-full sm:w-auto shrink-0 min-h-[44px]"
                        >
                            {retryingPayment ? 'Redirecting...' : 'Complete Payment'}
                        </Button>
                    </div>
                )}

                {((appointment as any).status?.toLowerCase() === 'confirmed' &&
                    (appointment as any).payment_status?.toLowerCase() === 'paid') && (
                    <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center gap-2">
                                <CheckCircle size={18} className="shrink-0" />
                                <h2 className="text-base sm:text-lg font-bold">Consultation Confirmed &amp; Paid</h2>
                            </div>
                            <p className="text-xs sm:text-sm text-emerald-50">
                                {getDoctorName()} •{' '}
                                {appointment.date ? formatAppointmentDateTime(appointment.date) : 'Scheduled'}{' '}
                                {(appointment as any).duration_minutes
                                    ? `• ${(appointment as any).duration_minutes} mins`
                                    : ''}
                            </p>
                        </div>
                        <Link href={`/dashboard/telemedicine/session/${appointment.id}`} className="w-full sm:w-auto shrink-0">
                            <Button
                                variant="outline"
                                className="w-full sm:w-auto min-h-[44px] bg-white text-emerald-700 border-white hover:bg-emerald-50 font-semibold"
                            >
                                Join Live Session
                            </Button>
                        </Link>
                    </div>
                )}

                {/* Waiting State Banner */}
                {isWaiting && (
                    <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-6 text-white shadow-lg overflow-hidden relative">
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                    <Clock size={20} className="text-blue-200 animate-pulse" />
                                    <h2 className="text-xl font-bold">Waiting for Medical Staff</h2>
                                </div>
                                <p className="text-blue-100/80 text-sm max-w-md">
                                    Your case has been successfully submitted. A doctor or nurse will review your symptoms and join the consultation shortly.
                                </p>
                            </div>
                            <div className="flex items-center gap-4 bg-white/10 backdrop-blur-md p-4 rounded-xl border border-white/20">
                                <div className="w-10 h-10 rounded-full bg-blue-400/30 flex items-center justify-center">
                                    <Activity size={20} className="animate-bounce" />
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest opacity-60">Status</p>
                                    <p className="text-sm font-bold">In Triage Queue</p>
                                </div>
                            </div>
                        </div>
                        {/* Decorative Circles */}
                        <div className="absolute -right-12 -top-12 w-48 h-48 bg-white/5 rounded-full" />
                        <div className="absolute -left-12 -bottom-12 w-32 h-32 bg-white/5 rounded-full" />
                    </div>
                )}

                {/* Telemedicine Scheduled Call Banner */}
                {appointment.status === 'SCHEDULED' && appointment.type && ['voice', 'video'].includes(appointment.type) && (
                    <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 rounded-2xl p-6 text-white shadow-lg overflow-hidden relative border border-emerald-500/20">
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                    <div className="bg-white/20 p-2 rounded-xl backdrop-blur-md border border-white/10 animate-pulse">
                                        {appointment.type === 'video' ? (
                                            <Video size={20} className="text-white" />
                                        ) : (
                                            <Phone size={20} className="text-white" />
                                        )}
                                    </div>
                                    <h2 className="text-xl font-bold tracking-tight">
                                        Scheduled Telemedicine {appointment.type === 'video' ? 'Video' : 'Voice'} Call
                                    </h2>
                                </div>
                                <p className="text-emerald-100/90 text-sm max-w-lg leading-relaxed font-medium">
                                    Your provider, <strong className="text-white">{getDoctorName()}</strong>, has scheduled a live {appointment.type} consultation session. You can join the session room directly using the button below.
                                </p>
                                
                                {/* Particulars Badge Grid */}
                                <div className="flex flex-wrap gap-2.5 pt-1">
                                    <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/20 text-xs font-semibold">
                                        <Calendar size={13} className="text-emerald-250" />
                                        <span>{appointment.date ? new Date(appointment.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Pending'}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/20 text-xs font-semibold">
                                        <Clock size={13} className="text-emerald-250" />
                                        <span>{appointment.date ? new Date(appointment.date).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : 'Pending'}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/20 text-xs font-semibold">
                                        <Activity size={13} className="text-emerald-250" />
                                        <span>Duration: {appointment.duration || '30 mins'}</span>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="flex flex-col sm:flex-row items-stretch md:items-center gap-3">
                                <Link 
                                    href={`/dashboard/telemedicine/session/${appointment.id}`}
                                    className="inline-flex items-center justify-center gap-2 bg-white hover:bg-emerald-50 text-emerald-800 font-extrabold px-6 py-3.5 rounded-xl transition-all shadow-md active:scale-95 group/btn"
                                >
                                    {appointment.type === 'video' ? <Video size={16} /> : <Phone size={16} />}
                                    Join Session Room
                                </Link>
                            </div>
                        </div>
                        {/* Decorative Premium Glow Circles */}
                        <div className="absolute -right-12 -top-12 w-48 h-48 bg-white/10 rounded-full blur-2xl" />
                        <div className="absolute -left-12 -bottom-12 w-32 h-32 bg-emerald-500/20 rounded-full blur-xl" />
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column: Case Details & History */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Patient Request Card */}
                        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden group hover:border-blue-200 transition-colors">
                            <div className="bg-gray-50/50 p-4 border-b border-gray-200 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="bg-blue-600 p-2 rounded-lg text-white">
                                        <FileText size={18} />
                                    </div>
                                    <div>
                                        <h2 className="font-bold text-gray-900 text-sm">Consultation Details</h2>
                                        <p className="text-[10px] text-gray-500 uppercase tracking-tighter">Submitted on {new Date(appointment.date || "").toLocaleDateString()}</p>
                                    </div>
                                </div>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${appointment.severity === 'severe' ? 'bg-red-100 text-red-700' :
                                    appointment.severity === 'moderate' ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'
                                    }`}>
                                    {appointment.severity || 'mild'}
                                </span>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900 mb-2 leading-tight">{appointment.title}</h3>
                                    <p className="text-gray-600 text-sm leading-relaxed">
                                        {appointment.description || appointment.symptoms}
                                    </p>
                                </div>

                                {appointment.medication_details && (
                                    <div className="bg-amber-50/50 border border-amber-100 rounded-xl p-3 flex items-start gap-2">
                                        <AlertCircle size={14} className="text-amber-600 mt-0.5" />
                                        <div>
                                            <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">Current Medication</p>
                                            <p className="text-xs text-amber-700">{appointment.medication_details}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Consultation Outcome: Call Summary for Video/Audio OR Chat Box for Chat Consultations */}
                        {!isChatConsultation ? (
                            <div className="space-y-5">
                                {/* Call Type & Status Pill Row */}
                                <div className="bg-white rounded-2xl border border-border shadow-sm p-5 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                                            isVideoCall ? 'bg-sky-50 text-sky-700' : 'bg-emerald-50 text-emerald-700'
                                        }`}>
                                            {isVideoCall ? <Video size={20} /> : <Phone size={20} />}
                                        </div>
                                        <div>
                                            <h2 className="font-bold text-text-primary text-sm sm:text-base">
                                                {isVideoCall ? 'Video Call Consultation' : isAudioCall ? 'Audio Call Consultation' : 'Consultation Summary'}
                                            </h2>
                                            <p className="text-xs text-text-secondary">
                                                {(appointment.date ? formatAppointmentDateTime(appointment.date) : 'Schedule pending')}
                                                {(appointment as any).duration_minutes ? ` • ${(appointment as any).duration_minutes} mins` : ''}
                                            </p>
                                        </div>
                                    </div>
                                    <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                                        (appointment.status || '').toLowerCase() === 'completed'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : 'bg-sky-50 text-sky-700 border-sky-200'
                                    }`}>
                                        {(appointment.status || '').toLowerCase() === 'completed' ? 'Call Completed' : 'Call Session'}
                                    </span>
                                </div>

                                {/* AI Call Summary */}
                                <div className="bg-gradient-to-br from-indigo-50/50 via-white to-white rounded-2xl border border-indigo-100 shadow-sm p-5 sm:p-6 space-y-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="font-bold text-indigo-950 text-sm sm:text-base flex items-center gap-2">
                                            <span className="p-1.5 rounded-lg bg-indigo-100 text-indigo-600">
                                                <Sparkles size={15} />
                                            </span>
                                            AI Call Overview
                                        </h3>
                                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                                            Summary
                                        </span>
                                    </div>

                                    {parsedAiSummary && typeof parsedAiSummary === 'object' ? (
                                        <div className="space-y-3 text-sm">
                                            {parsedAiSummary.case_summary && (
                                                <div className="bg-white rounded-xl p-3.5 border border-indigo-100/70">
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-1">Case Summary</p>
                                                    <p className="text-text-primary leading-relaxed">{parsedAiSummary.case_summary}</p>
                                                </div>
                                            )}
                                            {parsedAiSummary.possible_diagnosis && (
                                                <div className="bg-white rounded-xl p-3.5 border border-indigo-100/70">
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-1">Possible Diagnosis</p>
                                                    <p className="text-text-primary leading-relaxed">{parsedAiSummary.possible_diagnosis}</p>
                                                </div>
                                            )}
                                            {parsedAiSummary.consultation_description && (
                                                <div className="bg-white rounded-xl p-3.5 border border-indigo-100/70">
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-1">Consultation Details</p>
                                                    <p className="text-text-secondary leading-relaxed">{parsedAiSummary.consultation_description}</p>
                                                </div>
                                            )}
                                        </div>
                                    ) : callSummary?.ai_summary ? (
                                        <p className="text-sm text-text-secondary leading-relaxed bg-white rounded-xl p-4 border border-indigo-100/70">
                                            {callSummary.ai_summary}
                                        </p>
                                    ) : (
                                        <p className="text-sm text-text-secondary bg-white/80 rounded-xl p-4 border border-dashed border-indigo-100">
                                            The AI summary for this call will appear here once your session ends and is processed.
                                        </p>
                                    )}
                                </div>

                                {/* Doctor's Notes */}
                                <div className="bg-white rounded-2xl border border-border shadow-sm p-5 sm:p-6 space-y-3">
                                    <h3 className="font-bold text-text-primary text-sm sm:text-base flex items-center gap-2">
                                        <span className="p-1.5 rounded-lg bg-emerald-50 text-primary">
                                            <Activity size={15} />
                                        </span>
                                        Doctor&apos;s Notes
                                    </h3>
                                    {doctorNotesText ? (
                                        <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap bg-gray-50 rounded-xl p-4 border border-border/70">
                                            {doctorNotesText}
                                        </p>
                                    ) : (
                                        <p className="text-sm text-text-secondary bg-gray-50/70 rounded-xl p-4 border border-dashed border-border">
                                            No clinical notes added yet. Your provider will post their notes here after the call.
                                        </p>
                                    )}
                                </div>

                                {/* Prescriptions (Main Column for Calls) */}
                                {prescriptions.length > 0 ? (
                                    <PrescriptionCard
                                        id={prescriptions[0]?.id}
                                        doctorName={getDoctorName()}
                                        date={prescriptions[0]?.created_at || appointment.date || ''}
                                        items={prescriptions.map((p) => ({
                                            medicine: p.medication,
                                            dosage: p.dosage,
                                            frequency: p.frequency,
                                            duration: p.duration,
                                        }))}
                                    />
                                ) : (
                                    <div className="bg-white rounded-2xl border border-border shadow-sm p-5 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                                            <Pill size={18} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-bold text-text-primary">Prescriptions</h3>
                                            <p className="text-xs text-text-secondary">
                                                Any medications prescribed during or after your call will appear here for download.
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {/* Lab Requests placeholder if none active */}
                                {referrals.length === 0 && uploadedResults.length === 0 && (
                                    <div className="bg-white rounded-2xl border border-border shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                                                <FlaskConical size={18} />
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-bold text-text-primary">Lab Requests &amp; Referrals</h3>
                                                <p className="text-xs text-text-secondary">
                                                    No lab tests or referrals requested yet. You can still upload a test or scan result for your doctor.
                                                </p>
                                            </div>
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="shrink-0 text-xs font-bold"
                                            onClick={() => {
                                                setSelectedReferralId('NONE');
                                                setIsUploadModalOpen(true);
                                            }}
                                        >
                                            Upload Result
                                        </Button>
                                    </div>
                                )}
                            </div>
                        ) : (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between px-1">
                                <div className="flex items-center gap-2">
                                    <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                                    <h2 className="font-bold text-gray-900 text-sm">Case Conversation</h2>
                                </div>
                                <span className="text-[10px] font-medium text-gray-400 uppercase tracking-widest">
                                    {messages.length} {messages.length === 1 ? 'Message' : 'Messages'}
                                </span>
                            </div>

                            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col h-[500px] relative">
                                {/* Chat Area */}
                                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
                                    {messages.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-center p-8">
                                            <div className="bg-gray-100 p-4 rounded-full mb-4">
                                                <MessageSquare size={32} className="text-gray-300" />
                                            </div>
                                            <p className="text-gray-500 text-sm font-medium">No messages yet.</p>
                                            <p className="text-gray-400 text-xs mt-1">Chat will begin once a doctor joins the case.</p>
                                        </div>
                                    ) : (
                                        messages.map((msg) => (
                                            <ChatBubble key={msg.id} message={msg} viewingAs="PATIENT" />
                                        ))
                                    )}
                                    <div ref={messagesEndRef} />
                                </div>

                                {/* Input Area */}
                                <div className="p-4 bg-white border-t border-gray-100">
                                    <div className="flex gap-2 items-center">
                                        <input
                                            type="file"
                                            id="lab-upload"
                                            className="hidden"
                                            accept="image/*"
                                            onChange={handleImageUpload}
                                            disabled={isWaiting || uploading}
                                        />
                                        <label
                                            htmlFor="lab-upload"
                                            className={`p-2 rounded-xl border border-gray-200 text-gray-400 hover:text-blue-600 hover:border-blue-200 cursor-pointer transition-all ${uploading ? 'animate-pulse' : ''}`}
                                            title="Upload Lab Result"
                                        >
                                            {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImageIcon size={18} />}
                                        </label>

                                        <input
                                            type="text"
                                            value={replyText}
                                            onChange={(e) => setReplyText(e.target.value)}
                                            placeholder={isWaiting ? "Waiting for staff to join..." : "Type your message..."}
                                            disabled={isWaiting}
                                            className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/10 focus:border-blue-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                            onKeyDown={(e) => e.key === 'Enter' && handleSendReply()}
                                        />
                                        <Button
                                            onClick={() => handleSendReply()}
                                            disabled={(!replyText.trim() && !uploading) || isWaiting}
                                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md shadow-blue-200 transition-transform hover:scale-105 active:scale-95"
                                        >
                                            <Send size={18} />
                                        </Button>
                                    </div>
                                    {uploading && <p className="text-[10px] text-blue-500 mt-2 flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Uploading lab result...</p>}
                                </div>
                            </div>
                        </div>
                        )}
                    </div>

                    {/* Right Column: Case Summary & Doctor Info */}
                    <div className="space-y-6">
                        {/* Doctor Overview */}
                        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 text-center space-y-4">
                            <div className="relative mx-auto w-20 h-20">
                                <div className={`w-full h-full rounded-2xl flex items-center justify-center border-4 border-white shadow-xl ${isWaiting ? 'bg-gray-100 text-gray-300' : 'bg-emerald-100 text-emerald-600'
                                    }`}>
                                    {isWaiting ? <User size={40} /> : <Stethoscope size={40} />}
                                </div>
                                {!isWaiting && (
                                    <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-green-500 border-4 border-white rounded-full" />
                                )}
                            </div>

                            <div>
                                <h3 className="font-bold text-gray-900">{isWaiting ? 'Pending Assignment' : getDoctorName()}</h3>
                                <p className="text-xs text-gray-500 font-medium">
                                    {isWaiting ? 'Awaiting medical review' : ((appointment.doctor as any)?.role ? (appointment.doctor as any).role.replace('-', ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) : 'Assigned Practitioner')}
                                </p>
                            </div>

                            {!isWaiting && (
                                <div className="pt-4 border-t border-gray-100 grid grid-cols-1 gap-2">
                                    <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-emerald-600 bg-emerald-50 py-2 rounded-lg">
                                        <ShieldCheck size={14} /> VERIFIED PROVIDER
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Referral requests card */}
                        {referrals.length > 0 && (
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-widest flex items-center gap-2">
                                    <Hospital size={16} className="text-primary" /> Active Referrals & Tests
                                </h3>
                                <div className="space-y-3">
                                    {referrals.map(ref => (
                                        <div key={ref.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[9px] font-extrabold uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                                                    {ref.request_type} referral
                                                </span>
                                                <span className="text-[9px] font-bold text-slate-400">
                                                    {new Date(ref.created_at).toLocaleDateString()}
                                                </span>
                                            </div>
                                            
                                            <p className="text-xs font-bold text-slate-800">
                                                📍 {ref.is_external ? ref.external_facility_name : ref.facility?.name}
                                            </p>
                                            
                                            {ref.clinical_notes && (
                                                <p className="text-[11px] text-slate-500 italic leading-normal">
                                                    "{ref.clinical_notes}"
                                                </p>
                                            )}

                                            <Button
                                                size="sm"
                                                className="w-full bg-primary hover:bg-primary-hover text-white text-xs font-bold h-8 mt-1.5"
                                                onClick={() => {
                                                    setSelectedReferralId(ref.id);
                                                    setIsUploadModalOpen(true);
                                                }}
                                            >
                                                Upload Results
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Uploaded Results Card */}
                        {uploadedResults.length > 0 && (
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-widest flex items-center gap-2">
                                    <FileText size={16} className="text-indigo-650" /> Medical Reports & Results
                                </h3>
                                <div className="space-y-3">
                                    {uploadedResults.map(result => (
                                        <div key={result.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[9px] font-extrabold uppercase bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded">
                                                    {result.result_type.replace('_', ' ')}
                                                </span>
                                                <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${
                                                    result.status === 'reviewed' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                    {result.status === 'reviewed' ? 'Reviewed' : 'Awaiting Review'}
                                                </span>
                                            </div>
                                            
                                            <div className="text-xs space-y-1">
                                                <p className="font-semibold text-slate-700 truncate">
                                                    📄 {result.file_name || 'Report Document'}
                                                </p>
                                                {result.referral_request?.facility?.name && (
                                                    <p className="text-[10px] text-slate-405 font-bold">
                                                        Source: {result.referral_request.facility.name}
                                                    </p>
                                                )}
                                            </div>

                                            <a 
                                                href={result.file_url} 
                                                target="_blank" 
                                                rel="noreferrer" 
                                                className="w-full bg-white hover:bg-slate-100 border text-slate-700 text-[10px] font-bold py-1.5 rounded-lg text-center transition-colors block"
                                            >
                                                View Document
                                            </a>

                                            {/* Doctor Review Notes if reviewed */}
                                            {result.status === 'reviewed' && result.doctor_review_notes && (
                                                <div className="bg-emerald-50 border border-emerald-100 p-2.5 rounded-lg text-[11px] text-emerald-800 space-y-1">
                                                    <p className="font-bold uppercase tracking-wider text-[8px] text-emerald-600">Doctor's Review Notes</p>
                                                    <p className="italic font-medium">"{result.doctor_review_notes}"</p>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Prescriptions in sidebar only for chat consultations (calls show it prominently in main column) */}
                        {isChatConsultation && prescriptions.length > 0 && (
                            <div className="animate-in slide-in-from-right-4 duration-500">
                                <PrescriptionCard
                                    id={prescriptions[0]?.id}
                                    doctorName={getDoctorName()}
                                    date={prescriptions[0]?.created_at || appointment.date || ''}
                                    items={prescriptions.map(p => ({
                                        medicine: p.medication,
                                        dosage: p.dosage,
                                        frequency: p.frequency,
                                        duration: p.duration
                                    }))}
                                />
                            </div>
                        )}


                        {/* Consultation Note in sidebar only for chat consultations */}
                        {isChatConsultation && !isWaiting && appointment.doctor_response && (
                            <div className="bg-blue-50/50 rounded-2xl border border-blue-100 p-5 space-y-3">
                                <h4 className="text-xs font-bold text-blue-900 uppercase tracking-wider flex items-center gap-2">
                                    <Activity size={14} /> Doctor's Summary
                                </h4>
                                <p className="text-sm text-blue-800 leading-relaxed italic">
                                    "{appointment.doctor_response}"
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Results Upload Modal */}
            <UploadResultModal
                isOpen={isUploadModalOpen}
                onClose={() => {
                    setIsUploadModalOpen(false);
                    setSelectedReferralId(undefined);
                }}
                patientId={userRef.current || ''}
                appointmentId={appointment.id}
                initialReferralId={selectedReferralId}
                onSuccess={() => {
                    fetchReferrals(appointment.id);
                    fetchUploadedResults(appointment.id);
                    fetchAppointmentDetails(appointment.id);
                }}
            />
        </div>
    );
}
