export type Language = 'hi-IN' | 'en-IN' | 'hinglish';

export interface ComplaintAnalysis {
  category: string;
  description: string;
  landmark: string | null;
  area: string | null;
  city: string | null;
  duration: string | null;
  priority: string;
  department: string;
  language: string;
  missing_fields: string[];
  follow_up_question: string | null;
  processing_mode: 'groq_llm' | 'deterministic_fallback' | string;
}

export interface StatusHistoryItem {
  id: number;
  previous_status: string | null;
  new_status: string;
  note: string | null;
  created_at: string;
}

export interface Complaint {
  id: number;
  reference_id: string;
  category: string;
  original_transcript: string;
  description: string;
  language: string;
  landmark: string | null;
  city: string | null;
  area: string | null;
  latitude: number | null;
  longitude: number | null;
  department: string;
  priority: string;
  status: 'Received' | 'Under Review' | 'In Progress' | 'Resolved' | 'Rejected' | string;
  submission_type: string;
  photo_url?: string | null;
  photo_category?: string | null;
  photo_description?: string | null;
  photo_mismatch?: boolean;
  created_at: string;
  updated_at: string;
  status_history?: StatusHistoryItem[];
}

export interface CreateComplaintPayload {
  category: string;
  original_transcript: string;
  description: string;
  language?: string;
  landmark?: string | null;
  city?: string | null;
  area?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  department: string;
  priority?: string;
  photo_url?: string | null;
  photo_category?: string | null;
  photo_description?: string | null;
  photo_mismatch?: boolean;
}

export interface PhotoUploadResult {
  photo_url: string;
  detected_category: string;
  description: string;
  confidence: number;
  category_match: boolean;
  mismatch_warning: string | null;
  suggested_category: string;
  method: string;
}

export interface PriorityResult {
  priority_level: string;
  score: number;
  explanation: string;
  factors: string[];
}

export interface RoutingResult {
  category: string;
  recommended_department: string;
  sub_division: string;
  routing_reason: string;
  standard_sla_hours: number;
  contact_officer: string;
  is_simulated: boolean;
  simulation_notice: string;
}

export interface PriorityRoutingResult {
  priority: PriorityResult;
  routing: RoutingResult;
}

export interface WelfareAnalysis {
  query: string;
  matched_scheme: string;
  department: string;
  summary: string;
  eligibility_criteria: string[];
  required_documents: string[];
  official_portal: string;
  disclaimer: string;
}
