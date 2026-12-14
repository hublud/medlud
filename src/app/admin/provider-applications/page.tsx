'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ShieldCheck, CheckCircle2, XCircle, Clock, AlertTriangle, Stethoscope, HeartHandshake, Eye, X, Mail } from 'lucide-react';

export default function AdminProviderApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedApp, setSelectedApp] = useState<any | null>(null);

  const loadApplications = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterStatus) params.set('status', filterStatus);
      if (filterRole) params.set('role', filterRole);
      const res = await fetch(`/api/admin/provider-applications?${params.toString()}`);
      const data = await res.json();
      setApplications(data.applications || []);
    } catch (err) {
      console.error('Failed to load applications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, [filterStatus, filterRole]);

  const updateStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch('/api/admin/provider-applications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        await loadApplications();
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const resendActivationEmail = async (id: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch('/api/admin/provider-applications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, resend_invitation: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedApp(data.application);
        await loadApplications();
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
            <ShieldCheck className="text-primary" /> Provider Applications & Credentialing
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Verify MDCN and NMCN registrations before approving doctors and nurses for the Medlud marketplace.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="px-3 py-2 rounded-xl border border-border text-sm bg-white"
          >
            <option value="">All Roles</option>
            <option value="doctor">Doctors</option>
            <option value="nurse">Nurses</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-border text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Additional Information Required">Additional Info Required</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-border animate-pulse" />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-border p-12 text-center text-text-secondary">
          No provider applications found.
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => (
            <div key={app.id} className="bg-white rounded-2xl border border-border p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${app.role === 'doctor' ? 'bg-primary/10 text-primary' : 'bg-amber-100 text-amber-800'}`}>
                    {app.role === 'doctor' ? <Stethoscope size={12} /> : <HeartHandshake size={12} />}
                    {app.role.toUpperCase()}
                  </span>
                  <h2 className="text-lg font-bold text-text-primary">{app.full_name}</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-text-primary">
                    {app.status}
                  </span>
                </div>
                <p className="text-sm text-text-secondary">
                  {app.speciality} • {app.qualifications} • {app.years_of_experience} yrs exp
                </p>
                <p className="text-xs text-text-secondary">
                  <strong>{app.regulatory_body}:</strong> {app.registration_number} | <strong>Email:</strong> {app.email} | <strong>Phone:</strong> {app.phone}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedApp(app)}
                >
                  <Eye size={14} className="mr-1" /> Details
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={updatingId === app.id}
                  onClick={() => updateStatus(app.id, 'Under Review')}
                >
                  <Clock size={14} className="mr-1" /> Review
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={updatingId === app.id || app.status === 'Approved'}
                  onClick={() => updateStatus(app.id, 'Approved')}
                >
                  <CheckCircle2 size={14} className="mr-1" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  disabled={updatingId === app.id}
                  onClick={() => updateStatus(app.id, 'Rejected')}
                >
                  <XCircle size={14} className="mr-1" /> Reject
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-amber-700 border-amber-200 hover:bg-amber-50"
                  disabled={updatingId === app.id}
                  onClick={() => updateStatus(app.id, 'Suspended')}
                >
                  <AlertTriangle size={14} className="mr-1" /> Suspend
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedApp && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedApp(null)}
        >
          <div
            className="bg-white rounded-2xl border border-border max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl overflow-hidden shrink-0 border border-border">
                  {selectedApp.profile_photo_url ? (
                    <img src={selectedApp.profile_photo_url} alt={selectedApp.full_name} className="w-full h-full object-cover" />
                  ) : (
                    selectedApp.full_name?.charAt(0) || 'P'
                  )}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-text-primary">{selectedApp.full_name}</h2>
                  <p className="text-sm text-primary font-medium">{selectedApp.speciality} • {selectedApp.role.toUpperCase()}</p>
                  <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-text-primary">
                    {selectedApp.status}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedApp(null)} className="p-1.5 rounded-lg text-text-secondary hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div><span className="text-text-secondary block text-xs">Email</span><strong>{selectedApp.email}</strong></div>
              <div><span className="text-text-secondary block text-xs">Phone</span><strong>{selectedApp.phone}</strong></div>
              <div><span className="text-text-secondary block text-xs">Date of Birth</span><strong>{selectedApp.date_of_birth || 'N/A'}</strong></div>
              <div><span className="text-text-secondary block text-xs">Years of Experience</span><strong>{selectedApp.years_of_experience} years</strong></div>
              <div><span className="text-text-secondary block text-xs">Qualifications</span><strong>{selectedApp.qualifications}</strong></div>
              <div><span className="text-text-secondary block text-xs">Institution Attended</span><strong>{selectedApp.institution_attended}</strong></div>
              <div><span className="text-text-secondary block text-xs">{selectedApp.regulatory_body} Registration</span><strong>{selectedApp.registration_number}</strong></div>
              <div><span className="text-text-secondary block text-xs">Practising Licence</span><strong>{selectedApp.practising_licence_number || 'N/A'}</strong></div>
            </div>

            {selectedApp.biography && (
              <div className="text-sm">
                <span className="text-text-secondary block text-xs mb-1">Professional Biography</span>
                <p className="p-3 rounded-xl bg-gray-50 border border-border text-text-primary">{selectedApp.biography}</p>
              </div>
            )}

            {selectedApp.settlement_account && (
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-sm space-y-1">
                <span className="text-xs font-bold text-emerald-800 uppercase block">Settlement Bank Account (For Payouts)</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <div><span className="text-xs text-text-secondary block">Bank Name</span><strong>{selectedApp.settlement_account.bank_name || 'N/A'}</strong></div>
                  <div><span className="text-xs text-text-secondary block">Account Number</span><strong className="font-mono">{selectedApp.settlement_account.account_number || 'N/A'}</strong></div>
                  <div><span className="text-xs text-text-secondary block">Account Name</span><strong>{selectedApp.settlement_account.account_name || 'N/A'}</strong></div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-3 border-t border-border">
              <Button size="sm" variant="primary" disabled={updatingId === selectedApp.id || selectedApp.status === 'Approved'} onClick={() => { updateStatus(selectedApp.id, 'Approved'); setSelectedApp(null); }}>
                <CheckCircle2 size={14} className="mr-1" /> Approve
              </Button>
              {selectedApp.status === 'Approved' && !selectedApp.invitation_used_at && (
                <Button size="sm" variant="outline" className="border-primary text-primary hover:bg-primary/5" disabled={updatingId === selectedApp.id} onClick={() => resendActivationEmail(selectedApp.id)}>
                  <Mail size={14} className="mr-1" /> {updatingId === selectedApp.id ? 'Sending...' : 'Resend Activation Mail'}
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={updatingId === selectedApp.id} onClick={() => { updateStatus(selectedApp.id, 'Under Review'); setSelectedApp(null); }}>
                <Clock size={14} className="mr-1" /> Mark Under Review
              </Button>
              <Button size="sm" variant="outline" className="text-red-600 border-red-200" disabled={updatingId === selectedApp.id} onClick={() => { updateStatus(selectedApp.id, 'Rejected'); setSelectedApp(null); }}>
                <XCircle size={14} className="mr-1" /> Reject
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
