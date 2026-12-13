'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ShieldCheck, CheckCircle2, XCircle, Clock, AlertTriangle, Stethoscope, HeartHandshake } from 'lucide-react';

export default function AdminProviderApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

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
    </div>
  );
}
