import React, { useState } from 'react';
import { ShieldCheck, Search, HelpCircle, ExternalLink, AlertTriangle, BookOpen, Check, FileText } from 'lucide-react';
import { Language, WelfareAnalysis } from '../types';
import { api } from '../services/api';

interface WelfarePageProps {
  language: Language;
}

export const WelfarePage: React.FC<WelfarePageProps> = ({ language }) => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<WelfareAnalysis | null>(null);

  const sampleQueries = [
    "Main ration card ke liye eligible hoon kya?",
    "PM Awas Yojana ke liye kya documents chahiye?",
    "PM Kisan Samman Nidhi ke 6000 rupees kaise milte hain?",
    "Ayushman Bharat golden card kaise banega?",
  ];

  const handleSearch = async (text: string) => {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const res = await api.queryWelfare(text, language);
      setAnalysis(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      
      {/* Header */}
      <div className="text-center space-y-2">
        <span className="text-xs font-bold text-accent uppercase tracking-wider">
          Secondary Civic Assistance Module
        </span>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-primary font-['Manrope']">
          Government Welfare Schemes Assistant
        </h1>
        <p className="text-xs sm:text-sm text-muted max-w-xl mx-auto">
          Ask conversational questions about welfare schemes in Hindi or English to review standard eligibility and official documents.
        </p>
      </div>

      {/* Inquiry Input */}
      <div className="bg-white border border-border p-5 rounded-2xl shadow-xs space-y-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type or ask, e.g. 'Main ration card ke liye eligible hoon kya?'"
            className="flex-1 text-xs sm:text-sm px-4 py-3 border border-border rounded-xl bg-background/50 focus:outline-none focus:ring-1 focus:ring-primary"
            onKeyDown={(e) => e.key === 'Enter' && handleSearch(query)}
          />
          <button
            type="button"
            disabled={loading || !query.trim()}
            onClick={() => handleSearch(query)}
            className="px-6 py-3 rounded-xl bg-primary text-white text-xs sm:text-sm font-semibold hover:bg-primary-light disabled:opacity-50"
          >
            {loading ? 'Searching...' : 'Ask Assistant'}
          </button>
        </div>

        {/* Quick Sample Prompts */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <span className="text-[11px] font-bold text-muted">Suggested Samples:</span>
          {sampleQueries.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuery(q);
                handleSearch(q);
              }}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-secondary/60 hover:bg-secondary text-primary font-medium transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Analysis Result */}
      {analysis && (
        <div className="bg-white border border-border p-6 sm:p-8 rounded-2xl shadow-xs space-y-6">
          <div className="flex items-start justify-between pb-4 border-b border-border">
            <div>
              <span className="text-xs font-bold text-accent uppercase tracking-wider block">
                Matched Welfare Scheme
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-primary font-['Manrope'] mt-1">
                {analysis.matched_scheme}
              </h2>
              <p className="text-xs text-muted mt-1">{analysis.department}</p>
            </div>
            <a
              href={analysis.official_portal}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary text-primary text-xs font-semibold hover:bg-secondary-hover"
            >
              <span>Official Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <p className="text-xs sm:text-sm text-charcoal leading-relaxed">
            {analysis.summary}
          </p>

          {/* Eligibility Highlights */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
              <Check className="w-4 h-4 text-emerald-600" />
              General Eligibility Criteria
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {analysis.eligibility_criteria.map((item, i) => (
                <div key={i} className="p-3 rounded-lg bg-background border border-border text-xs text-charcoal flex items-start gap-2">
                  <span className="font-bold text-primary">•</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Required Documents */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-accent" />
              Required Documentation
            </h4>
            <div className="flex flex-wrap gap-2">
              {analysis.required_documents.map((doc, i) => (
                <span key={i} className="text-xs px-3 py-1.5 rounded-lg bg-secondary/40 text-primary font-semibold border border-secondary">
                  {doc}
                </span>
              ))}
            </div>
          </div>

          {/* Mandated Official Verification Disclaimer */}
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Mandatory Verification Disclaimer:</span>
              <span>{analysis.disclaimer}</span>
            </div>
          </div>

        </div>
      )}

    </div>
  );
};
