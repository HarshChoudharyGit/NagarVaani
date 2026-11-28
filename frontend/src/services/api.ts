import { Complaint, ComplaintAnalysis, CreateComplaintPayload, WelfareAnalysis, PhotoUploadResult, PriorityRoutingResult } from '../types';

export const BACKEND_URL = (
  (import.meta as any).env?.VITE_BACKEND_URL ||
  (import.meta as any).env?.VITE_API_URL ||
  'https://nagarvaani-8md0.onrender.com'
).replace(/\/+$/, '');

export const API_BASE = `${BACKEND_URL}/api`;

export function getMediaUrl(path?: string | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  return `${BACKEND_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

export const api = {
  getMediaUrl,

  async getHealth() {
    const res = await fetch(`${API_BASE}/health`);
    if (!res.ok) throw new Error('Backend health check failed');
    return res.json();
  },

  async analyzeComplaint(transcript: string, language: string = 'hi-IN'): Promise<ComplaintAnalysis> {
    const res = await fetch(`${API_BASE}/complaints/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, language }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to analyze complaint');
    }
    return res.json();
  },

  async uploadPhoto(file: File, voiceCategory?: string): Promise<PhotoUploadResult> {
    const formData = new FormData();
    formData.append('file', file);
    if (voiceCategory) {
      formData.append('voice_category', voiceCategory);
    }

    const res = await fetch(`${API_BASE}/complaints/upload-photo`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Photo upload failed');
    }
    return res.json();
  },

  async createComplaint(payload: CreateComplaintPayload): Promise<Complaint> {
    const res = await fetch(`${API_BASE}/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to create complaint');
    }
    return res.json();
  },

  async getComplaints(params?: { category?: string; status?: string; search?: string }): Promise<Complaint[]> {
    const searchParams = new URLSearchParams();
    if (params?.category) searchParams.append('category', params.category);
    if (params?.status) searchParams.append('status', params.status);
    if (params?.search) searchParams.append('search', params.search);

    const qs = searchParams.toString();
    const res = await fetch(`${API_BASE}/complaints${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error('Failed to fetch complaints');
    return res.json();
  },

  async getComplaint(idOrRef: string): Promise<Complaint> {
    const res = await fetch(`${API_BASE}/complaints/${encodeURIComponent(idOrRef)}`);
    if (!res.ok) throw new Error('Complaint not found');
    return res.json();
  },

  async updateComplaintStatus(idOrRef: string, status: string, note?: string): Promise<Complaint> {
    const res = await fetch(`${API_BASE}/complaints/${encodeURIComponent(idOrRef)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, note }),
    });
    if (!res.ok) throw new Error('Failed to update status');
    return res.json();
  },

  async queryWelfare(query: string, language: string = 'hi-IN'): Promise<WelfareAnalysis> {
    const res = await fetch(`${API_BASE}/welfare/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, language }),
    });
    if (!res.ok) throw new Error('Failed to query welfare scheme');
    return res.json();
  },

  async getCommunityPulseAnalytics() {
    const res = await fetch(`${API_BASE}/community-pulse/analytics`);
    if (!res.ok) throw new Error('Failed to fetch Community Pulse analytics');
    return res.json();
  },

  async seedDemoClusters() {
    const res = await fetch(`${API_BASE}/community-pulse/seed-demo-data`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to seed demo data');
    return res.json();
  },

  async calculatePriority(
    category: string,
    transcript: string,
    duration?: string | null,
    corroboratingReports: number = 1,
    hasPhotoEvidence: boolean = false
  ): Promise<PriorityRoutingResult> {
    const formData = new FormData();
    formData.append('category', category);
    formData.append('transcript', transcript);
    if (duration) formData.append('duration', duration);
    formData.append('corroborating_reports', String(corroboratingReports));
    formData.append('has_photo_evidence', String(hasPhotoEvidence));

    const res = await fetch(`${API_BASE}/complaints/calculate-priority`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error('Failed to calculate priority');
    return res.json();
  },

  // Module A: Smart Routing Optimizer
  async getWorkers(department?: string) {
    const qs = department && department !== 'all' ? `?department=${encodeURIComponent(department)}` : '';
    const res = await fetch(`${API_BASE}/workers${qs}`);
    if (!res.ok) throw new Error('Failed to load workers');
    return res.json();
  },

  async getWorkerTasks(workerId: string) {
    const res = await fetch(`${API_BASE}/workers/${encodeURIComponent(workerId)}/tasks`);
    if (!res.ok) throw new Error('Failed to load worker tasks');
    return res.json();
  },

  async optimizeRoutes(payload: {
    department: string;
    worker_ids?: string[];
    complaint_ids?: string[];
    travel_mode?: string;
    max_shift_minutes?: number;
    objective?: string;
  }) {
    const res = await fetch(`${API_BASE}/routing/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Route optimization failed');
    return res.json();
  },

  async approveOptimization(optId: string) {
    const res = await fetch(`${API_BASE}/routing/${encodeURIComponent(optId)}/approve`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to approve optimization');
    return res.json();
  },

  async updateWorkOrder(workOrderId: string, payload: { status?: string; worker_id?: string; completion_note?: string }) {
    const res = await fetch(`${API_BASE}/work-orders/${encodeURIComponent(workOrderId)}/assignment`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to update work order');
    return res.json();
  },

  // Module B: 3D Civic Digital Twin
  async getDigitalTwinOverview() {
    const res = await fetch(`${API_BASE}/digital-twin/overview`);
    if (!res.ok) throw new Error('Failed to load Digital Twin overview');
    return res.json();
  },

  async getDigitalTwinBuildings() {
    const res = await fetch(`${API_BASE}/digital-twin/buildings`);
    if (!res.ok) throw new Error('Failed to load buildings GeoJSON');
    return res.json();
  },

  async getDigitalTwinComplaints(params?: { category?: string; status?: string; priority?: string }) {
    const sp = new URLSearchParams();
    if (params?.category && params.category !== 'all') sp.append('category', params.category);
    if (params?.status && params.status !== 'all') sp.append('status', params.status);
    if (params?.priority && params.priority !== 'all') sp.append('priority', params.priority);
    const qs = sp.toString();
    const res = await fetch(`${API_BASE}/digital-twin/complaints${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error('Failed to load Digital Twin complaints');
    return res.json();
  },

  async getDigitalTwinClusters() {
    const res = await fetch(`${API_BASE}/digital-twin/clusters`);
    if (!res.ok) throw new Error('Failed to load Digital Twin clusters');
    return res.json();
  },

  async getDigitalTwinRoute(optId: string = 'latest') {
    const res = await fetch(`${API_BASE}/digital-twin/routes/${encodeURIComponent(optId)}`);
    if (!res.ok) throw new Error('Failed to load Digital Twin routes');
    return res.json();
  },

  async getDigitalTwinWorkers() {
    const res = await fetch(`${API_BASE}/digital-twin/workers`);
    if (!res.ok) throw new Error('Failed to load Digital Twin workers');
    return res.json();
  },

  // Module C: Unified Record Engine
  async uploadEvidence(idOrRef: string, file: File, stage: string = 'after_work', uploadedBy: string = 'field_worker', note?: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('evidence_stage', stage);
    formData.append('uploaded_by', uploadedBy);
    if (note) formData.append('note', note);
    const res = await fetch(`${API_BASE}/records/${encodeURIComponent(idOrRef)}/evidence`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error('Failed to upload evidence');
    return res.json();
  }
};
