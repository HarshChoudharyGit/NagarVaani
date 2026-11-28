import React, { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  Mic, MicOff, AlertTriangle, ArrowRight, CheckCircle2, RotateCcw, 
  Volume2, HelpCircle, Check, Loader2, Sparkles, Activity, Globe2, Radio,
  Camera, Upload, Image as ImageIcon, X, AlertCircle, Shield, Building2, Clock
} from 'lucide-react';
import { Language, ComplaintAnalysis, Complaint, PhotoUploadResult, PriorityRoutingResult } from '../types';
import { useVoiceRecognition } from '../hooks/useVoiceRecognition';
import { api } from '../services/api';
import { LocationPicker } from '../components/LocationPicker';

interface VoiceAssistantPageProps {
  language: Language;
}

type Step = 'record' | 'analyzing' | 'clarify' | 'review' | 'submitted';

export const VoiceAssistantPage: React.FC<VoiceAssistantPageProps> = ({ language: initialLang }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Local language switcher for voice page
  const [currentLang, setCurrentLang] = useState<Language>(initialLang);

  // Workflow states
  const [step, setStep] = useState<Step>('record');
  const [clarifyAnswer, setClarifyAnswer] = useState('');
  const [analysis, setAnalysis] = useState<ComplaintAnalysis | null>(null);
  const [submittedComplaint, setSubmittedComplaint] = useState<Complaint | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Review state fields
  const [reviewCategory, setReviewCategory] = useState('');
  const [reviewDescription, setReviewDescription] = useState('');
  const [reviewLandmark, setReviewLandmark] = useState('');
  const [reviewArea, setReviewArea] = useState('');
  const [reviewCity, setReviewCity] = useState('Prayagraj');
  const [reviewLat, setReviewLat] = useState<number | null>(null);
  const [reviewLng, setReviewLng] = useState<number | null>(null);
  const [reviewDept, setReviewDept] = useState('');
  const [reviewPriority, setReviewPriority] = useState('medium');

  // Feature 1: Photo Evidence state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoAnalysis, setPhotoAnalysis] = useState<PhotoUploadResult | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Feature 3 & 4: Priority scoring & Department routing state
  const [priorityData, setPriorityData] = useState<PriorityRoutingResult | null>(null);
  const [priorityLoading, setPriorityLoading] = useState(false);

  const {
    isListening,
    recordingState,
    setRecordingState,
    transcript,
    setTranscript,
    interimTranscript,
    duration,
    audioLevel,
    error: voiceError,
    startListening,
    stopListening,
    resetTranscript,
    speakText,
  } = useVoiceRecognition(currentLang);

  // Quick preset loader for hackathon scenario demonstration
  const handleLoadDemoScenario = () => {
    const demo = "Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai.";
    setTranscript(demo);
  };

  // State text badge mapping
  const getRecordingStateBadge = () => {
    switch (step) {
      case 'record':
        if (isListening) return { text: 'Listening', color: 'bg-accent/15 text-accent border-accent/30', pulse: true };
        return { text: 'Ready to listen', color: 'bg-emerald-50 text-emerald-800 border-emerald-200', pulse: false };
      case 'analyzing':
        return { text: 'Processing request', color: 'bg-blue-50 text-blue-800 border-blue-200', pulse: true };
      case 'clarify':
        return { text: 'Asking for additional information', color: 'bg-amber-50 text-amber-800 border-amber-200', pulse: false };
      case 'review':
        return { text: 'Ready for review', color: 'bg-purple-50 text-purple-800 border-purple-200', pulse: false };
      case 'submitted':
        return { text: 'Complaint submitted', color: 'bg-emerald-50 text-emerald-800 border-emerald-200', pulse: false };
    }
  };

  // Trigger analysis
  const handleAnalyze = async (textToAnalyze: string) => {
    if (!textToAnalyze.trim()) {
      setErrorMessage('Please provide a complaint message before proceeding.');
      return;
    }
    setErrorMessage(null);
    setStep('analyzing');
    setRecordingState('processing');

    try {
      const result = await api.analyzeComplaint(textToAnalyze, currentLang);
      setAnalysis(result);

      // Pre-fill review fields
      setReviewCategory(result.category);
      setReviewDescription(result.description);
      setReviewLandmark(result.landmark || '');
      setReviewArea(result.area || '');
      setReviewCity(result.city || 'Prayagraj');
      setReviewDept(result.department);
      setReviewPriority(result.priority || 'medium');

      // Check if missing fields require clarification
      if (result.missing_fields && result.missing_fields.length > 0 && result.follow_up_question) {
        setStep('clarify');
        setRecordingState('asking_info');
        speakText(result.follow_up_question, currentLang);
      } else {
        setStep('review');
        setRecordingState('ready_for_review');
        // Auto-calculate priority
        fetchPriority(result.category, textToAnalyze, result.duration);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error communicating with AI service');
      setStep('record');
      setRecordingState('ready_to_listen');
    }
  };

  // Handle Photo Evidence Upload & Vision Analysis
  const fetchPriority = async (category: string, text: string, duration?: string | null) => {
    setPriorityLoading(true);
    try {
      const result = await api.calculatePriority(
        category, text, duration, 1, !!photoAnalysis
      );
      setPriorityData(result);
      // Apply calculated priority and routed department
      setReviewPriority(result.priority.priority_level);
      setReviewDept(result.routing.recommended_department);
    } catch (err) {
      console.error('Priority calculation failed', err);
    } finally {
      setPriorityLoading(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoError(null);

    // Validate size (< 8MB)
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError('Image file is too large. Maximum allowed size is 8 MB.');
      return;
    }

    // Validate type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setPhotoError('Invalid image format. Supported formats: JPG, PNG, WEBP.');
      return;
    }

    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setPhotoUploading(true);

    try {
      const result = await api.uploadPhoto(file, reviewCategory);
      setPhotoAnalysis(result);
    } catch (err: any) {
      setPhotoError(err.message || 'Vision analysis failed');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoAnalysis(null);
    setPhotoError(null);
  };

  const handleApplySuggestedCategory = () => {
    if (photoAnalysis?.suggested_category) {
      setReviewCategory(photoAnalysis.suggested_category);
    }
  };

  // Submit missing information
  const handleClarifySubmit = () => {
    if (!clarifyAnswer.trim()) {
      setStep('review');
      setRecordingState('ready_for_review');
      return;
    }

    const updatedTranscript = `${transcript} ${clarifyAnswer}`.trim();
    setTranscript(updatedTranscript);
    if (!reviewLandmark) {
      setReviewLandmark(clarifyAnswer);
    }
    setClarifyAnswer('');
    setStep('review');
    setRecordingState('ready_for_review');
    // Auto-calculate priority after clarification
    fetchPriority(reviewCategory, `${transcript} ${clarifyAnswer}`.trim(), analysis?.duration);
  };

  // Final confirmation submission to backend
  const handleConfirmComplaint = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const payload = {
        category: reviewCategory,
        original_transcript: transcript,
        description: reviewDescription,
        language: currentLang,
        landmark: reviewLandmark || null,
        city: reviewCity || 'Prayagraj',
        area: reviewArea || null,
        latitude: reviewLat,
        longitude: reviewLng,
        department: reviewDept,
        priority: reviewPriority,
        photo_url: photoAnalysis?.photo_url || null,
        photo_category: photoAnalysis?.detected_category || null,
        photo_description: photoAnalysis?.description || null,
        photo_mismatch: photoAnalysis ? !photoAnalysis.category_match : false,
      };

      const complaint = await api.createComplaint(payload);
      setSubmittedComplaint(complaint);
      setStep('submitted');
      setRecordingState('complaint_submitted');
      setIsSubmitting(false);

      // Speak confirmation
      const confirmationMsg = currentLang === 'en-IN'
        ? `Your complaint for ${complaint.category} has been registered with reference ID ${complaint.reference_id}.`
        : `Aapki ${complaint.category} ki shikayat darj ho chuki hai. Reference ID hai ${complaint.reference_id}.`;
      speakText(confirmationMsg, currentLang);
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMessage(err.message || 'Failed to submit complaint');
    }
  };

  const handleStartNew = () => {
    resetTranscript();
    setAnalysis(null);
    setSubmittedComplaint(null);
    setErrorMessage(null);
    handleRemovePhoto();
    setPriorityData(null);
    setStep('record');
    setRecordingState('ready_to_listen');
  };

  const stateBadge = getRecordingStateBadge();

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      
      {/* Top Status & Language Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted">Status:</span>
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${stateBadge.color}`}>
            <span className={`w-2 h-2 rounded-full ${stateBadge.pulse ? 'bg-current animate-ping' : 'bg-current'}`} />
            <span>{stateBadge.text}</span>
          </span>
        </div>

        {/* Local language selection */}
        <div className="flex items-center gap-2">
          <Globe2 className="w-3.5 h-3.5 text-muted" />
          <div className="flex bg-white border border-border rounded-lg p-0.5 text-xs">
            <button
              onClick={() => setCurrentLang('hi-IN')}
              className={`px-2.5 py-0.5 rounded font-medium transition-all ${
                currentLang === 'hi-IN' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-charcoal'
              }`}
            >
              हिन्दी
            </button>
            <button
              onClick={() => setCurrentLang('en-IN')}
              className={`px-2.5 py-0.5 rounded font-medium transition-all ${
                currentLang === 'en-IN' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-charcoal'
              }`}
            >
              English
            </button>
            <button
              onClick={() => setCurrentLang('hinglish')}
              className={`px-2.5 py-0.5 rounded font-medium transition-all ${
                currentLang === 'hinglish' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-charcoal'
              }`}
            >
              Hinglish
            </button>
          </div>
        </div>
      </div>

      {/* Workflow Step Progress Bar */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs font-semibold text-muted mb-2">
          <span className={step === 'record' || step === 'analyzing' ? 'text-primary font-bold' : ''}>1. Voice Input</span>
          <span className={step === 'clarify' ? 'text-primary font-bold' : ''}>2. Clarify</span>
          <span className={step === 'review' ? 'text-primary font-bold' : ''}>3. Review, Photo & Map</span>
          <span className={step === 'submitted' ? 'text-primary font-bold' : ''}>4. Reference ID</span>
        </div>
        <div className="h-1.5 w-full bg-border rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{
              width:
                step === 'record' ? '25%' :
                step === 'analyzing' ? '40%' :
                step === 'clarify' ? '50%' :
                step === 'review' ? '75%' : '100%'
            }}
          />
        </div>
      </div>

      {errorMessage && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* ================= SCREEN 2: VOICE ASSISTANT / RECORD ================= */}
      {step === 'record' && (
        <div className="space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-primary font-['Manrope']">
              Voice Complaint Assistant
            </h2>
            <p className="text-xs sm:text-sm text-muted">
              Tap the microphone to speak your complaint naturally.
            </p>
          </div>

          {/* Quick Demo Scenario Trigger */}
          <div className="flex items-center justify-between bg-white border border-border p-3.5 rounded-xl text-xs">
            <div>
              <span className="font-bold text-primary block">Official Evaluation Scenario:</span>
              <span className="text-muted italic">"Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai."</span>
            </div>
            <button
              type="button"
              onClick={handleLoadDemoScenario}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-secondary text-primary font-semibold hover:bg-secondary-hover text-xs"
            >
              Use Sample
            </button>
          </div>

          {/* Large Voice Recording Interface */}
          <div className="bg-white border border-border rounded-2xl p-8 text-center space-y-6 shadow-xs">
            
            {/* Real Audio Waveform / Level Meter */}
            <div className="h-8 flex items-center justify-center gap-1.5">
              {isListening ? (
                <>
                  <div className="flex items-center gap-1">
                    {[15, 35, 60, 90, 75, 45, 80, 50, 30].map((baseHeight, i) => {
                      const dynamicHeight = Math.max(12, Math.min(32, Math.round((baseHeight * (audioLevel + 30)) / 100)));
                      return (
                        <span
                          key={i}
                          className="w-1.5 rounded-full bg-accent transition-all duration-75"
                          style={{ height: `${dynamicHeight}px` }}
                        />
                      );
                    })}
                  </div>
                  <span className="text-[11px] font-mono font-bold text-accent ml-2">
                    {duration}s
                  </span>
                </>
              ) : (
                <span className="text-xs text-muted flex items-center gap-1">
                  <Radio className="w-3.5 h-3.5 text-muted" />
                  <span>Microphone idle</span>
                </span>
              )}
            </div>

            <div className="relative inline-block">
              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                className={`w-28 h-28 rounded-full flex flex-col items-center justify-center transition-all shadow-md relative z-10 ${
                  isListening
                    ? 'bg-accent text-white recording-pulse'
                    : 'bg-primary text-white hover:bg-primary-light'
                }`}
                aria-label={isListening ? 'Stop Listening' : 'Start Listening'}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-9 h-9 mb-1" />
                    <span className="text-[11px] font-bold uppercase tracking-wider">Stop</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-9 h-9 mb-1 text-accent" />
                    <span className="text-[11px] font-bold uppercase tracking-wider">Tap to Speak</span>
                  </>
                )}
              </button>
            </div>

            {/* Live Transcript Display */}
            <div className="min-h-[90px] p-4 rounded-xl bg-background border border-border text-left">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-muted uppercase tracking-wider">
                  Live Voice Transcript
                </span>
                {transcript && (
                  <span className="text-[10px] text-muted font-mono">{transcript.length} chars</span>
                )}
              </div>
              <p className="text-sm text-charcoal font-medium leading-relaxed">
                {transcript ? (
                  <>
                    {transcript}
                    {interimTranscript && <span className="text-muted italic"> {interimTranscript}</span>}
                  </>
                ) : (
                  <span className="text-muted italic">
                    Spoken words will appear here automatically. You can also edit or type manually below.
                  </span>
                )}
              </p>
            </div>

            {voiceError && (
              <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                {voiceError}
              </p>
            )}

            {/* Manual Text Fallback / Editor */}
            <div className="pt-2 border-t border-border text-left">
              <label className="block text-xs font-semibold text-charcoal mb-1">
                Editable Transcript / Manual Text Fallback:
              </label>
              <textarea
                rows={2}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Type or edit your civic complaint here..."
                className="w-full text-xs p-3 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Proceed Button */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={resetTranscript}
                className="text-xs text-muted hover:text-charcoal font-semibold flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={() => handleAnalyze(transcript)}
                disabled={!transcript.trim() || isListening}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-light disabled:opacity-50 transition-colors shadow-xs"
              >
                <span>Analyze & Extract Intent</span>
                <ArrowRight className="w-4 h-4 text-accent" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SCREEN: ANALYZING STATE ================= */}
      {step === 'analyzing' && (
        <div className="bg-white border border-border rounded-2xl p-12 text-center space-y-4">
          <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto" />
          <h3 className="font-bold text-lg text-primary font-['Manrope']">Understanding Civic Complaint...</h3>
          <p className="text-xs text-muted max-w-sm mx-auto">
            Extracting category, duration, landmark, and department using Groq LLM / deterministic fallback engine.
          </p>
        </div>
      )}

      {/* ================= SCREEN 3: CONVERSATION / CLARIFY ================= */}
      {step === 'clarify' && analysis && (
        <div className="bg-white border border-border rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <span className="text-xs font-bold text-accent uppercase tracking-wider block mb-1">
              Conversational Follow-Up
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-primary font-['Manrope']">
              A Little More Information Needed
            </h2>
            <p className="text-xs text-muted mt-1">
              Our assistant recognized the category as <strong>{analysis.category}</strong>, but requires location clarification.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-background border border-border space-y-2 text-xs">
            <div>
              <span className="font-semibold text-muted">Original Spoken Statement: </span>
              <span className="italic text-charcoal">"{transcript}"</span>
            </div>
            <div>
              <span className="font-semibold text-muted">Responsible Department: </span>
              <span className="text-primary font-medium">{analysis.department}</span>
            </div>
          </div>

          {/* Follow-up question bubble */}
          <div className="p-4 rounded-xl bg-secondary/60 border border-secondary text-primary space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs uppercase tracking-wide flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-accent" />
                Assistant Question:
              </span>
              <button
                type="button"
                onClick={() => speakText(analysis.follow_up_question || '', currentLang)}
                className="text-xs text-primary font-semibold flex items-center gap-1 hover:underline"
              >
                <Volume2 className="w-3.5 h-3.5 text-accent" />
                <span>Listen Aloud</span>
              </button>
            </div>
            <p className="text-sm font-semibold">{analysis.follow_up_question}</p>
          </div>

          {/* Answer input */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-charcoal">
              Your Answer (e.g. "Near Hanuman Mandir" or "Civil Lines Gali 4"):
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={clarifyAnswer}
                onChange={(e) => setClarifyAnswer(e.target.value)}
                placeholder="Type nearest landmark or street..."
                className="flex-1 text-xs px-3 py-2.5 border border-border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary"
                onKeyDown={(e) => e.key === 'Enter' && handleClarifySubmit()}
              />
              <button
                type="button"
                onClick={handleClarifySubmit}
                className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-light"
              >
                Submit
              </button>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                setStep('record');
                setRecordingState('ready_to_listen');
              }}
              className="text-xs text-muted hover:text-charcoal font-semibold"
            >
              Back to Recording
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('review');
                setRecordingState('ready_for_review');
                fetchPriority(reviewCategory, transcript, analysis?.duration);
              }}              className="text-xs text-accent font-semibold hover:underline"
            >
              Skip and Review Directly →
            </button>
          </div>
        </div>
      )}

      {/* ================= SCREEN 4: COMPLAINT REVIEW, PHOTO EVIDENCE & LOCATION MAP ================= */}
      {step === 'review' && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-primary font-['Manrope']">
              Review Civic Complaint
            </h2>
            <p className="text-xs sm:text-sm text-muted">
              Verify structured details, attach photo evidence, and inspect the location pin before submission.
            </p>
          </div>

          <div className="bg-white border border-border rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
            
            {/* Header with Mode Badge */}
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div>
                <span className="text-[11px] font-bold text-muted uppercase tracking-wider block">
                  Detected Category
                </span>
                <span className="text-lg font-bold text-primary">{reviewCategory}</span>
              </div>
              <div className="text-right">
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-secondary text-primary font-semibold">
                  Mode: {analysis?.processing_mode === 'groq_llm' ? 'Groq AI' : 'Deterministic Fallback'}
                </span>
              </div>
            </div>

            {/* ================= FEATURE 3 & 4: PRIORITY SCORING & DEPARTMENT ROUTING ================= */}
            <div className="p-5 rounded-xl border border-border bg-background/40 space-y-4">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-accent" />
                <h3 className="font-bold text-sm text-primary uppercase tracking-wider">
                  Priority Scoring & Department Routing
                </h3>
              </div>

              {priorityLoading ? (
                <div className="flex items-center gap-2 text-xs text-accent py-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Computing priority score and routing department...</span>
                </div>
              ) : priorityData ? (
                <div className="space-y-4">
                  {/* Priority Score Card */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-white border border-border text-center">
                      <span className="text-[11px] font-bold text-muted uppercase tracking-wider block mb-1">Score</span>
                      <span className={`text-2xl font-mono font-extrabold ${
                        priorityData.priority.score >= 75 ? 'text-red-600' :
                        priorityData.priority.score >= 50 ? 'text-accent' :
                        'text-primary'
                      }`}>
                        {priorityData.priority.score}/100
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-border text-center">
                      <span className="text-[11px] font-bold text-muted uppercase tracking-wider block mb-1">Priority</span>
                      <span className={`text-sm font-bold uppercase px-3 py-1 rounded-full ${
                        priorityData.priority.priority_level === 'urgent' ? 'bg-red-100 text-red-700' :
                        priorityData.priority.priority_level === 'high' ? 'bg-orange-100 text-orange-700' :
                        priorityData.priority.priority_level === 'medium' ? 'bg-amber-100 text-amber-700' :
                        'bg-emerald-100 text-emerald-700'
                      }`}>
                        {priorityData.priority.priority_level}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-border text-center">
                      <span className="text-[11px] font-bold text-muted uppercase tracking-wider block mb-1">SLA Target</span>
                      <span className="text-sm font-bold text-primary flex items-center justify-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-accent" />
                        {priorityData.routing.standard_sla_hours}h
                      </span>
                    </div>
                  </div>

                  {/* Scoring Factors */}
                  {priorityData.priority.factors.length > 0 && (
                    <div className="text-xs space-y-1">
                      <span className="font-semibold text-muted block">Scoring Factors:</span>
                      {priorityData.priority.factors.map((f, i) => (
                        <div key={i} className="flex items-start gap-1.5 text-charcoal">
                          <span className="text-accent mt-0.5">•</span>
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Department Routing Card */}
                  <div className="p-4 rounded-xl bg-secondary/40 border border-secondary space-y-2">
                    <div className="flex items-center gap-2 text-xs">
                      <Building2 className="w-4 h-4 text-primary" />
                      <span className="font-bold text-primary">Recommended Department:</span>
                    </div>
                    <div className="text-sm font-bold text-primary">{priorityData.routing.recommended_department}</div>
                    <div className="text-xs text-muted">
                      Sub-division: {priorityData.routing.sub_division}
                    </div>
                    <div className="text-xs text-muted">
                      Contact: {priorityData.routing.contact_officer}
                    </div>
                    <div className="text-xs text-muted italic">
                      Reason: {priorityData.routing.routing_reason}
                    </div>
                    <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                      ⚠️ {priorityData.routing.simulation_notice}
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fetchPriority(reviewCategory, transcript, analysis?.duration)}
                  className="text-xs px-4 py-2 rounded-lg bg-primary text-white font-semibold hover:bg-primary-light"
                >
                  Calculate Priority & Route
                </button>
              )}
            </div>

            {/* Editable Fields */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-charcoal mb-1">
                  Problem Description
                </label>
                <textarea
                  rows={2}
                  value={reviewDescription}
                  onChange={(e) => setReviewDescription(e.target.value)}
                  className="w-full text-xs p-3 border border-border rounded-xl bg-background/40 focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-charcoal mb-1">
                    Responsible Department
                  </label>
                  <input
                    type="text"
                    value={reviewDept}
                    onChange={(e) => setReviewDept(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-border rounded-lg bg-background/40 focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-charcoal mb-1">
                    Priority Level
                  </label>
                  <select
                    value={reviewPriority}
                    onChange={(e) => setReviewPriority(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-border rounded-lg bg-background/40 focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              {/* Original Voice Transcript Box */}
              <div className="p-3.5 rounded-xl bg-background border border-border text-xs">
                <span className="font-bold text-muted block mb-1">Original Voice Transcript:</span>
                <p className="italic text-charcoal">{transcript}</p>
              </div>
            </div>

            {/* ================= FEATURE 1: PHOTO EVIDENCE MODULE ================= */}
            <div className="p-5 rounded-xl border border-border bg-background/40 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Camera className="w-5 h-5 text-accent" />
                  <h3 className="font-bold text-sm text-primary uppercase tracking-wider">
                    Photo Evidence Analysis
                  </h3>
                </div>
                <span className="text-[11px] text-muted">JPG, PNG, WEBP (Max 8MB)</span>
              </div>

              {photoError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{photoError}</span>
                </div>
              )}

              {/* Upload Input or Thumbnail Preview */}
              {!photoPreview ? (
                <label className="border-2 border-dashed border-border hover:border-primary rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-colors bg-white">
                  <Upload className="w-8 h-8 text-accent mb-2" />
                  <span className="text-xs font-semibold text-primary">Upload Complaint Photograph</span>
                  <span className="text-[11px] text-muted mt-0.5">Click or drag photo evidence of the civic issue</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-4 p-3 bg-white border border-border rounded-xl">
                    <img
                      src={photoPreview}
                      alt="Civic evidence"
                      className="w-24 h-24 object-cover rounded-lg border border-border shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-primary truncate">
                          {photoFile?.name}
                        </span>
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="text-muted hover:text-red-600 p-1 rounded-md"
                          title="Remove photo"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {photoUploading ? (
                        <div className="flex items-center gap-2 text-xs text-accent py-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Analyzing image with Vision Engine...</span>
                        </div>
                      ) : photoAnalysis ? (
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-charcoal">Visual Category:</span>
                            <span className="px-2 py-0.5 rounded bg-secondary text-primary font-bold text-[11px]">
                              {photoAnalysis.detected_category}
                            </span>
                            <span className="text-muted text-[10px]">
                              ({Math.round(photoAnalysis.confidence * 100)}% confidence • {photoAnalysis.method})
                            </span>
                          </div>
                          <p className="text-muted text-[11px] italic">
                            "{photoAnalysis.description}"
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Category Mismatch Warning Banner */}
                  {photoAnalysis && !photoAnalysis.category_match && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block">Photo Evidence Mismatch Detected:</span>
                          <p className="mt-0.5 leading-relaxed">{photoAnalysis.mismatch_warning}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleApplySuggestedCategory}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold text-xs hover:bg-amber-700"
                        >
                          Switch Category to "{photoAnalysis.suggested_category}"
                        </button>
                        <span className="text-muted text-[11px]">or keep current "{reviewCategory}"</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Location Verification Module */}
            <div>
              <LocationPicker
                initialLandmark={reviewLandmark}
                initialArea={reviewArea}
                initialCity={reviewCity}
                latitude={reviewLat}
                longitude={reviewLng}
                onChange={({ landmark, area, city, lat, lng }) => {
                  setReviewLandmark(landmark);
                  setReviewArea(area);
                  setReviewCity(city);
                  setReviewLat(lat);
                  setReviewLng(lng);
                }}
              />
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => {
                  setStep('record');
                  setRecordingState('ready_to_listen');
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-border text-charcoal text-xs font-semibold hover:bg-secondary/40"
              >
                ← Go Back and Edit
              </button>

              <button
                type="button"
                onClick={handleConfirmComplaint}
                disabled={isSubmitting || photoUploading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-light disabled:opacity-50 transition-colors shadow-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-accent" />
                    <span>Registering Complaint...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 text-accent" />
                    <span>Confirm & Generate Reference ID</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= SCREEN 5: CONFIRMATION WITH TTS & PHOTO PREVIEW ================= */}
      {step === 'submitted' && submittedComplaint && (
        <div className="bg-white border border-border rounded-2xl p-8 sm:p-10 space-y-8 shadow-xs text-center">
          
          <div className="w-16 h-16 rounded-full bg-secondary text-primary mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9 text-primary" />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold text-accent uppercase tracking-wider">
              Registration Confirmed
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-primary font-['Manrope']">
              Complaint Successfully Logged
            </h2>
            <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
              Your voice complaint and verified photo evidence have been recorded in the local municipal database.
            </p>
          </div>

          {/* Reference ID Card */}
          <div className="p-6 rounded-2xl bg-secondary/30 border border-secondary max-w-md mx-auto space-y-3">
            <span className="text-xs font-semibold text-muted block uppercase tracking-wider">
              Unique Reference Tracking ID
            </span>
            <div className="text-2xl sm:text-3xl font-mono font-extrabold text-primary tracking-wider">
              {submittedComplaint.reference_id}
            </div>
            <div className="text-xs text-charcoal font-medium">
              Category: <span className="font-bold">{submittedComplaint.category}</span>
            </div>
            <div className="text-xs text-muted">
              Location: {submittedComplaint.landmark || submittedComplaint.area || submittedComplaint.city}
            </div>

            {/* Attached Photo Evidence preview */}
            {submittedComplaint.photo_url && (
              <div className="pt-2 border-t border-secondary/50 flex items-center justify-center gap-2">
                <img
                  src={api.getMediaUrl(submittedComplaint.photo_url)}
                  alt="Attached evidence"
                  className="w-12 h-12 object-cover rounded-lg border border-border"
                />
                <span className="text-[11px] text-muted">
                  Photo evidence verified & attached
                </span>
              </div>
            )}
          </div>

          {/* Speech Readout trigger */}
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const msg = currentLang === 'en-IN'
                  ? `Your complaint for ${submittedComplaint.category} has been registered with reference ID ${submittedComplaint.reference_id}.`
                  : `Aapki ${submittedComplaint.category} ki shikayat darj ho chuki hai. Reference ID hai ${submittedComplaint.reference_id}.`;
                speakText(msg, currentLang);
              }}
              className="px-4 py-2 rounded-lg bg-background border border-border text-primary text-xs font-semibold hover:bg-secondary/40 flex items-center gap-2"
            >
              <Volume2 className="w-4 h-4 text-accent" />
              <span>Listen to Verbal Confirmation</span>
            </button>
          </div>

          {/* Demo Disclaimer */}
          <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs text-left max-w-lg mx-auto">
            <span className="font-bold block mb-1">Simulated Demonstration Disclaimer:</span>
            <p>
              This complaint is logged as a <strong>demo_submission</strong> for evaluation. No actual municipal dispatch is triggered without official municipal integration.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={handleStartNew}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-border text-charcoal text-xs font-semibold hover:bg-secondary/40"
            >
              Record Another Complaint
            </button>
            <button
              type="button"
              onClick={() => navigate(`/track?ref=${submittedComplaint.reference_id}`)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-light"
            >
              <span>View in Tracking Dashboard</span>
              <ArrowRight className="w-4 h-4 text-accent" />
            </button>
          </div>

        </div>
      )}

    </div>
  );
};
