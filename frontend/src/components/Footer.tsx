import React from 'react';
import { ShieldAlert, HeartHandshake } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-border bg-white/60 py-10 mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="font-extrabold text-lg text-primary font-['Manrope']">NagarVaani</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-primary font-semibold">नगरवाणी</span>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              A voice-first civic assistance platform empowering citizens to report neighbourhood infrastructure issues naturally in their own language without confusing government forms.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold text-primary uppercase tracking-wider mb-3">Municipal Demo Scope</h4>
            <p className="text-xs text-muted leading-relaxed">
              Tested for Tier-2 civic testbed: <strong>Prayagraj Municipal Corporation (Civil Lines & Katra)</strong>. Status transitions and reference IDs in this prototype are generated for demonstration and evaluation purposes.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold text-primary uppercase tracking-wider mb-3">Accessibility & Privacy</h4>
            <div className="flex items-start gap-2 text-xs text-muted mb-2">
              <ShieldAlert className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <span>Microphone and location are requested only with explicit user consent. Manual text & landmark entry is always available.</span>
            </div>
            <div className="flex items-start gap-2 text-xs text-muted">
              <HeartHandshake className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span>Designed with high contrast, legible typography, and zero unnecessary visual bloat.</span>
            </div>
          </div>
        </div>

        <div className="border-t border-border mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-muted">
          <p>© 2026 NagarVaani — "Your Voice. Your Neighbourhood. Your City."</p>
          <p className="mt-2 sm:mt-0 font-medium">Built for Civic Tech Hackathon</p>
        </div>
      </div>
    </footer>
  );
};
