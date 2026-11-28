import { Complaint, ComplaintAnalysis, CreateComplaintPayload, WelfareAnalysis, PhotoUploadResult } from '../types';

const API_BASE = '/api';

export const api = {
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
  }
};
