import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic, ArrowRight, CheckCircle2, ShieldCheck, MapPin, Clock, AlertCircle, Sparkles, Building2, ExternalLink } from 'lucide-react';
import { Language, Complaint } from '../types';
import { api } from '../services/api';

interface LandingPageProps {
  language: Language;
}

export const LandingPage: React.FC<LandingPageProps> = ({ language }) => {
  const [recentComplaints, setRecentComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getComplaints()
      .then((data) => {
        setRecentComplaints(data.slice(0, 3));
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  const t = {
    'hi-IN': {
      heroTitle: 'अपनी बोली में बताएं, मोहल्ले की समस्या हल कराएं',
      heroSubtitle: 'कोई कठिन सरकारी पोर्टल या अंग्रेजी फॉर्म भरने की जरूरत नहीं। बस बोलकर बताएं—सड़क का गड्ढा, बंद स्ट्रीटलाइट, या कचरा—नागरवाणी आपकी शिकायत दर्ज करेगी।',
      voiceCta: 'आवाज़ से शिकायत दर्ज करें',
      textCta: 'लिखित शिकायत करें',
      trackCta: 'शिकायत की स्थिति जांचें',
      welfareTitle: 'सरकारी योजना मार्गदर्शन',
      welfareDesc: 'राशन कार्ड, पीएम आवास, किसान सम्मान निधि या आयुष्मान भारत के बारे में अपनी भाषा में जानकारी प्राप्त करें।',
      recentTitle: 'हाल ही में दर्ज नागरिक शिकायतें',
      scenarioTitle: 'मुख्य प्रदर्शन परिदृश्य (Prayagraj Demo Scenario):',
      scenarioText: '"मेरी गली में हनुमान मंदिर के पास स्ट्रीटलाइट तीन दिन से खराब है।"',
    },
    'en-IN': {
      heroTitle: 'Speak Naturally, Report Local Civic Problems Effortlessly',
      heroSubtitle: 'No complicated government websites or English dropdown menus. Just speak about your streetlight, garbage, or road issue in your language—NagarVaani structures and logs your complaint.',
      voiceCta: 'Report Issue by Voice',
      textCta: 'Type a Complaint',
      trackCta: 'Track Existing Complaint',
      welfareTitle: 'Civic Welfare Scheme Assistant',
      welfareDesc: 'Ask about eligibility for Ration Card, PMAY, PM-Kisan, or Ayushman Bharat in conversational Hindi or English.',
      recentTitle: 'Recently Registered Civic Complaints',
      scenarioTitle: 'Standard Demonstration Scenario (Prayagraj):',
      scenarioText: '"Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai."',
    },
    'hinglish': {
      heroTitle: 'Voice Se Complaint Karo, Apne Shehar Ko Behtar Banao',
      heroSubtitle: 'Koi complicated forms ya English portals nahi. Bas naturally bolo—chahe streetlight kharab ho ya road ka gaddha—NagarVaani sab sambhal legi.',
      voiceCta: 'Voice Se Report Karein',
      textCta: 'Text Se Complaint Karein',
      trackCta: 'Track Status',
      welfareTitle: 'Govt Welfare Schemes Info',
      welfareDesc: 'Ration card ya Ayushman Bharat eligibility conversational tareeqe se samjhein.',
      recentTitle: 'Recent Neighbourhood Complaints',
      scenarioTitle: 'Demo Scenario (Prayagraj Testbed):',
      scenarioText: '"Meri gali mein Hanuman Mandir ke paas streetlight teen din se kharab hai."',
    }
  }[language];

  return (
    <div className="space-y-12 py-8">
      
      {/* Hero Section */}
      <section className="text-center max-w-3xl mx-auto px-4 pt-4 sm:pt-10">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-secondary/80 text-primary text-xs font-semibold mb-6 border border-primary/10">
          <Sparkles className="w-3.5 h-3.5 text-accent" />
          <span>Multilingual Civic Tech • Voice-First Accessibility</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-extrabold text-primary tracking-tight leading-[1.15] mb-5 font-['Manrope']">
          {t.heroTitle}
        </h1>

        <p className="text-sm sm:text-base text-muted max-w-2xl mx-auto leading-relaxed mb-8">
          {t.heroSubtitle}
        </p>

        {/* Primary Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/assistant?mode=voice"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-primary text-white font-semibold text-sm sm:text-base shadow-sm hover:bg-primary-light transition-all transform hover:-translate-y-0.5"
          >
            <Mic className="w-5 h-5 text-accent" />
            <span>{t.voiceCta}</span>
          </Link>

          <Link
            to="/assistant?mode=text"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white border border-border text-charcoal font-semibold text-sm sm:text-base hover:bg-secondary/40 transition-colors"
          >
            <span>{t.textCta}</span>
          </Link>

          <Link
            to="/track"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-xl text-primary font-semibold text-sm hover:underline"
          >
            <span>{t.trackCta}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Scenario Hint Box */}
        <div className="mt-8 p-4 rounded-xl bg-secondary/40 border border-secondary text-left text-xs max-w-xl mx-auto">
          <span className="font-bold text-primary block mb-1">{t.scenarioTitle}</span>
          <p className="italic text-charcoal font-medium">
            {t.scenarioText}
          </p>
        </div>
      </section>

      {/* How It Works: 4 Clean Steps */}
      <section className="max-w-5xl mx-auto px-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-border p-5 rounded-xl">
            <span className="w-7 h-7 rounded-full bg-secondary text-primary font-bold text-xs flex items-center justify-center mb-3">
              1
            </span>
            <h3 className="font-bold text-sm text-primary mb-1">Speak Naturally</h3>
            <p className="text-xs text-muted leading-relaxed">
              Report the issue in Hindi, English, or Hinglish via voice or text fallback.
            </p>
          </div>

          <div className="bg-white border border-border p-5 rounded-xl">
            <span className="w-7 h-7 rounded-full bg-secondary text-primary font-bold text-xs flex items-center justify-center mb-3">
              2
            </span>
            <h3 className="font-bold text-sm text-primary mb-1">AI Structured Parsing</h3>
            <p className="text-xs text-muted leading-relaxed">
              Extracts problem category, landmark, duration, and responsible department.
            </p>
          </div>

          <div className="bg-white border border-border p-5 rounded-xl">
            <span className="w-7 h-7 rounded-full bg-secondary text-primary font-bold text-xs flex items-center justify-center mb-3">
              3
            </span>
            <h3 className="font-bold text-sm text-primary mb-1">Review & Locate</h3>
            <p className="text-xs text-muted leading-relaxed">
              Check complaint summary and inspect location pin on OpenStreetMap.
            </p>
          </div>

          <div className="bg-white border border-border p-5 rounded-xl">
            <span className="w-7 h-7 rounded-full bg-secondary text-primary font-bold text-xs flex items-center justify-center mb-3">
              4
            </span>
            <h3 className="font-bold text-sm text-primary mb-1">Track with Ref ID</h3>
            <p className="text-xs text-muted leading-relaxed">
              Receive a unique reference ID and hear verbal confirmation readout.
            </p>
          </div>
        </div>
      </section>

      {/* Recent Complaints Dashboard Section */}
      <section className="max-w-5xl mx-auto px-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-lg text-primary">{t.recentTitle}</h2>
            <p className="text-xs text-muted">Real-time persistent SQLite complaint records</p>
          </div>
          <Link to="/track" className="text-xs font-semibold text-accent hover:underline flex items-center gap-1">
            <span>View All in Tracking</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="bg-white border border-border p-8 rounded-xl text-center text-xs text-muted">
            Loading recent complaints...
          </div>
        ) : recentComplaints.length === 0 ? (
          <div className="bg-white border border-border p-8 rounded-xl text-center">
            <Building2 className="w-8 h-8 text-muted mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold text-charcoal">No complaints registered yet</p>
            <p className="text-xs text-muted mt-1">Be the first to speak and report an issue in your neighbourhood.</p>
            <Link
              to="/assistant"
              className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-light"
            >
              <Mic className="w-3.5 h-3.5 text-accent" />
              <span>Record First Complaint</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recentComplaints.map((c) => (
              <div key={c.id} className="bg-white border border-border p-4 rounded-xl flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-mono font-bold text-accent px-2 py-0.5 rounded bg-accent/10">
                      {c.reference_id}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-secondary text-primary">
                      {c.status}
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-primary mb-1">{c.category}</h4>
                  <p className="text-xs text-charcoal line-clamp-2 mb-2">{c.description}</p>
                </div>
                <div className="pt-2 border-t border-border flex items-center justify-between text-[11px] text-muted">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-accent" />
                    <span className="truncate max-w-[120px]">{c.landmark || c.area || c.city}</span>
                  </span>
                  <span>{new Date(c.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Welfare Assistant Banner */}
      <section className="max-w-5xl mx-auto px-4 pb-6">
        <div className="bg-gradient-to-r from-primary to-primary-light text-white p-6 sm:p-8 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xs">
          <div className="space-y-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/15 text-secondary">
              Secondary Civic Module
            </span>
            <h3 className="text-xl sm:text-2xl font-bold font-['Manrope']">{t.welfareTitle}</h3>
            <p className="text-xs sm:text-sm text-white/80 max-w-xl">
              {t.welfareDesc}
            </p>
          </div>
          <Link
            to="/welfare"
            className="shrink-0 px-5 py-3 rounded-xl bg-white text-primary font-semibold text-xs sm:text-sm hover:bg-secondary transition-colors"
          >
            Ask About Schemes
          </Link>
        </div>
      </section>

    </div>
  );
};
