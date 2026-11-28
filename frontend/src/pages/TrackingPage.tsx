import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Filter, Clock, MapPin, CheckCircle, AlertCircle, RefreshCw, ChevronRight, FileText, Calendar, Building, Sparkles } from 'lucide-react';
import { Complaint, Language } from '../types';
import { api } from '../services/api';

interface TrackingPageProps {
  language: Language;
}

export const TrackingPage: React.FC<TrackingPageProps> = ({ language }) => {
  const [searchParams] = useSearchParams();
  const initialRef = searchParams.get('ref') || '';

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [searchQuery, setSearchQuery] = useState(initialRef);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const fetchComplaints = async () => {
    setLoading(true);
    try {
      const data = await api.getComplaints({
        search: searchQuery.trim() || undefined,
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
      });
      setComplaints(data);
      if (initialRef && data.length > 0) {
        const found = data.find(c => c.reference_id.toLowerCase() === initialRef.toLowerCase());
        if (found) {
          fetchDetails(found.reference_id);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, [statusFilter, categoryFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchComplaints();
  };

  const fetchDetails = async (idOrRef: string) => {
    try {
      const full = await api.getComplaint(idOrRef);
      setSelectedComplaint(full);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSimulateStatusChange = async (newStatus: string) => {
    if (!selectedComplaint) return;
    setUpdatingStatus(true);
    setMsg(null);
    try {
      const updated = await api.updateComplaintStatus(
        selectedComplaint.reference_id,
        newStatus,
        `Status transitioned to ${newStatus} in evaluator demo`
      );
      setSelectedComplaint(updated);
      setComplaints(prev => prev.map(c => c.id === updated.id ? updated : c));
      setMsg(`Status updated to "${newStatus}" (Simulated demo action)`);
    } catch (e: any) {
      setMsg(`Error: ${e.message}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Received':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Under Review':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'In Progress':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'Resolved':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'Rejected':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const statusSteps = ['Received', 'Under Review', 'In Progress', 'Resolved'];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-primary font-['Manrope']">
            Civic Complaint Tracking
          </h1>
          <p className="text-xs sm:text-sm text-muted">
            Search by Reference ID, category or locality to inspect complaint history.
          </p>
        </div>
        <button
          onClick={fetchComplaints}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-border text-xs font-semibold text-charcoal hover:bg-secondary/40 self-start"
        >
          <RefreshCw className="w-3.5 h-3.5 text-accent" />
          <span>Refresh Records</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-border p-4 rounded-xl shadow-xs">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reference ID (e.g. NV-20261128-...) or landmark..."
              className="w-full text-xs pl-9 pr-3 py-2.5 border border-border rounded-lg bg-background/50 focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full text-xs px-3 py-2.5 border border-border rounded-lg bg-background/50 focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">All Categories</option>
              <option value="Streetlight">Streetlight</option>
              <option value="Garbage Collection">Garbage Collection</option>
              <option value="Road Damage & Potholes">Road Damage</option>
              <option value="Water Leakage & Supply">Water Leakage</option>
              <option value="Drainage & Sewerage">Drainage</option>
              <option value="Public Sanitation & Hygiene">Sanitation</option>
            </select>
          </div>

          <div className="sm:col-span-3 flex gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full text-xs px-3 py-2.5 border border-border rounded-lg bg-background/50 focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">All Statuses</option>
              <option value="Received">Received</option>
              <option value="Under Review">Under Review</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-light shrink-0"
            >
              Filter
            </button>
          </div>
        </form>
      </div>

      {/* Main Grid: List on Left, Detail on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Complaint Cards */}
        <div className="lg:col-span-5 space-y-3">
          {loading ? (
            <div className="bg-white border border-border p-8 rounded-xl text-center text-xs text-muted">
              Loading complaints from SQLite...
            </div>
          ) : complaints.length === 0 ? (
            <div className="bg-white border border-border p-8 rounded-xl text-center space-y-2">
              <FileText className="w-8 h-8 text-muted mx-auto opacity-50" />
              <p className="text-sm font-semibold text-charcoal">No matching complaints found</p>
              <p className="text-xs text-muted">Try clearing search filters or report a new complaint.</p>
            </div>
          ) : (
            complaints.map((c) => {
              const isSelected = selectedComplaint?.id === c.id;
              return (
                <div
                  key={c.id}
                  onClick={() => fetchDetails(c.reference_id)}
                  className={`bg-white border p-4 rounded-xl cursor-pointer transition-all ${
                    isSelected ? 'border-primary ring-1 ring-primary shadow-xs' : 'border-border hover:border-muted/50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-mono font-bold text-accent px-2 py-0.5 rounded bg-accent/10">
                      {c.reference_id}
                    </span>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getStatusBadge(c.status)}`}>
                      {c.status}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-primary mb-1">{c.category}</h3>
                  <p className="text-xs text-charcoal line-clamp-2 mb-3">{c.description}</p>

                  <div className="flex items-center justify-between text-[11px] text-muted pt-2 border-t border-border">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-accent" />
                      <span className="truncate max-w-[150px]">{c.landmark || c.area || c.city}</span>
                    </span>
                    <span>{new Date(c.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Detailed Complaint Inspector */}
        <div className="lg:col-span-7">
          {selectedComplaint ? (
            <div className="bg-white border border-border p-6 rounded-2xl space-y-6 shadow-xs sticky top-20">
              
              <div className="flex items-start justify-between pb-4 border-b border-border">
                <div>
                  <span className="text-xs font-mono font-bold text-accent px-2.5 py-1 rounded bg-accent/10">
                    {selectedComplaint.reference_id}
                  </span>
                  <h2 className="text-xl font-extrabold text-primary font-['Manrope'] mt-2">
                    {selectedComplaint.category}
                  </h2>
                  <p className="text-xs text-muted flex items-center gap-1.5 mt-1">
                    <Building className="w-3.5 h-3.5 text-primary" />
                    <span>{selectedComplaint.department}</span>
                  </p>
                </div>
                <div className="text-right">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${getStatusBadge(selectedComplaint.status)}`}>
                    {selectedComplaint.status}
                  </span>
                  <span className="text-[11px] text-muted block mt-1">
                    Priority: {selectedComplaint.priority}
                  </span>
                </div>
              </div>

              {/* Status Timeline Workflow */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-primary uppercase tracking-wider">Status Progression</h4>
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {statusSteps.map((s, idx) => {
                    const currentIdx = statusSteps.indexOf(selectedComplaint.status);
                    const isPassed = currentIdx >= idx;
                    const isCurrent = selectedComplaint.status === s;
                    return (
                      <div
                        key={s}
                        className={`p-2.5 rounded-lg border text-center transition-all ${
                          isCurrent
                            ? 'bg-primary text-white border-primary font-bold'
                            : isPassed
                            ? 'bg-secondary/60 text-primary border-secondary font-semibold'
                            : 'bg-background text-muted border-border'
                        }`}
                      >
                        <span className="text-[10px] block opacity-80">Step {idx + 1}</span>
                        <span className="text-xs">{s}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Complaint Body */}
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-background border border-border text-xs">
                  <span className="font-bold text-muted block mb-1">Original Voice Transcript:</span>
                  <p className="italic text-charcoal">"{selectedComplaint.original_transcript}"</p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-border">
                    <span className="font-bold text-muted block mb-0.5">Landmark:</span>
                    <span className="font-medium text-charcoal">{selectedComplaint.landmark || 'Not specified'}</span>
                  </div>
                  <div className="p-3 rounded-lg border border-border">
                    <span className="font-bold text-muted block mb-0.5">City & Area:</span>
                    <span className="font-medium text-charcoal">{selectedComplaint.area ? `${selectedComplaint.area}, ${selectedComplaint.city}` : selectedComplaint.city}</span>
                  </div>
                </div>

                {selectedComplaint.latitude && selectedComplaint.longitude && (
                  <div className="text-[11px] font-mono text-muted bg-background p-2 rounded border border-border">
                    GPS Coordinates: {selectedComplaint.latitude.toFixed(4)}, {selectedComplaint.longitude.toFixed(4)}
                  </div>
                )}

                {/* Photo Evidence if attached */}
                {selectedComplaint.photo_url && (
                  <div className="p-3.5 rounded-xl border border-border bg-background space-y-2">
                    <span className="font-bold text-xs text-primary block">Attached Photo Evidence:</span>
                    <div className="flex items-start gap-3">
                      <img
                        src={api.getMediaUrl(selectedComplaint.photo_url)}
                        alt="Evidence"
                        className="w-24 h-24 object-cover rounded-lg border border-border shrink-0 shadow-xs"
                      />
                      <div className="text-xs space-y-1">
                        <span className="font-semibold text-charcoal block">
                          Visual Classification: {selectedComplaint.photo_category || 'Evidence Image'}
                        </span>
                        {selectedComplaint.photo_description && (
                          <p className="text-muted text-[11px] italic">
                            "{selectedComplaint.photo_description}"
                          </p>
                        )}
                        {selectedComplaint.photo_mismatch ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            Category Mismatch Flagged
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Evidence Corroborated
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Simulated Status Transition Controls for Hackathon Evaluators */}
              <div className="p-4 rounded-xl bg-secondary/20 border border-secondary space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-accent" />
                    Simulate Status Update (Evaluation Tool)
                  </span>
                  <span className="text-[10px] uppercase font-bold text-muted">Demo Mode</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {statusSteps.map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={updatingStatus || selectedComplaint.status === st}
                      onClick={() => handleSimulateStatusChange(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${
                        selectedComplaint.status === st
                          ? 'bg-primary text-white'
                          : 'bg-white border border-border text-charcoal hover:bg-secondary/50'
                      }`}
                    >
                      Move to {st}
                    </button>
                  ))}
                </div>
                {msg && <p className="text-xs text-primary font-medium">{msg}</p>}
              </div>

              {/* Timeline Status History */}
              {selectedComplaint.status_history && selectedComplaint.status_history.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-primary uppercase tracking-wider">Audit History</h4>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {selectedComplaint.status_history.map((h) => (
                      <div key={h.id} className="text-xs p-2.5 rounded-lg bg-background border border-border flex items-start justify-between">
                        <div>
                          <span className="font-bold text-primary">{h.new_status}</span>
                          {h.note && <p className="text-muted text-[11px] mt-0.5">{h.note}</p>}
                        </div>
                        <span className="text-[10px] text-muted font-mono">
                          {new Date(h.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="bg-white border border-border p-12 rounded-2xl text-center space-y-2">
              <FileText className="w-10 h-10 text-muted mx-auto opacity-40" />
              <h3 className="font-bold text-sm text-primary">Select a complaint to inspect</h3>
              <p className="text-xs text-muted">
                Click on any complaint card from the left panel to review full timeline, map coordinates and status updates.
              </p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
