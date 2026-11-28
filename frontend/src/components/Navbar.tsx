import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mic, ShieldQuestion, ListOrdered, Activity, Route as RouteIcon, Box } from 'lucide-react';
import { Language } from '../types';
import { api } from '../services/api';

interface NavbarProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ language, onLanguageChange }) => {
  const location = useLocation();
  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'disconnected'>('checking');
  const [groqActive, setGroqActive] = useState<boolean>(false);

  useEffect(() => {
    api.getHealth()
      .then((data) => {
        setBackendStatus(data.database === 'connected' ? 'connected' : 'disconnected');
        setGroqActive(data.groq_configured);
      })
      .catch(() => {
        setBackendStatus('disconnected');
      });
  }, []);

  return (
    <header className="sticky top-0 z-50 bg-[#F6F5F0]/95 backdrop-blur-md border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        
        {/* Brand & Wordmark */}
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center text-white font-bold shadow-sm group-hover:bg-primary-light transition-colors">
            <Mic className="w-5 h-5 text-accent" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xl tracking-tight text-primary font-['Manrope']">
                NagarVaani
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-primary font-semibold tracking-wide">
                नगरवाणी
              </span>
            </div>
            <p className="text-[11px] text-muted hidden sm:block">
              Your Voice. Your Neighbourhood. Your City.
            </p>
          </div>
        </Link>

        {/* Navigation Links */}
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            to="/assistant"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
              location.pathname === '/assistant'
                ? 'bg-primary text-white shadow-sm'
                : 'text-charcoal hover:bg-secondary/60'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span className="hidden sm:inline">Voice Assistant</span>
            <span className="sm:hidden">Report</span>
          </Link>

          <Link
            to="/community-pulse"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
              location.pathname === '/community-pulse'
                ? 'bg-primary text-white shadow-sm'
                : 'text-charcoal hover:bg-secondary/60'
            }`}
          >
            <Activity className="w-4 h-4 text-accent" />
            <span className="hidden sm:inline">Community Pulse</span>
            <span className="sm:hidden">Pulse</span>
          </Link>

          <Link
            to="/route-optimizer"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
              location.pathname === '/route-optimizer'
                ? 'bg-primary text-white shadow-sm'
                : 'text-charcoal hover:bg-secondary/60'
            }`}
          >
            <RouteIcon className="w-4 h-4 text-accent" />
            <span className="hidden lg:inline">Route Optimizer</span>
            <span className="lg:hidden">Routes</span>
          </Link>

          <Link
            to="/digital-twin"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
              location.pathname === '/digital-twin'
                ? 'bg-primary text-white shadow-sm'
                : 'text-charcoal hover:bg-secondary/60'
            }`}
          >
            <Box className="w-4 h-4 text-accent" />
            <span className="hidden lg:inline">3D Twin</span>
            <span className="lg:hidden">3D</span>
          </Link>

          <Link
            to="/track"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
              location.pathname === '/track'
                ? 'bg-primary text-white shadow-sm'
                : 'text-charcoal hover:bg-secondary/60'
            }`}
          >
            <ListOrdered className="w-4 h-4" />
            <span className="hidden sm:inline">Tracking</span>
            <span className="sm:hidden">Track</span>
          </Link>

          <Link
            to="/welfare"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5 ${
              location.pathname === '/welfare'
                ? 'bg-primary text-white shadow-sm'
                : 'text-charcoal hover:bg-secondary/60'
            }`}
          >
            <ShieldQuestion className="w-4 h-4" />
            <span className="hidden sm:inline">Welfare Guidance</span>
            <span className="sm:hidden">Welfare</span>
          </Link>
        </nav>

        {/* Language & Health status */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-white border border-border rounded-lg p-0.5 shadow-xs text-xs">
            <button
              onClick={() => onLanguageChange('hi-IN')}
              className={`px-2.5 py-1 rounded font-medium transition-all ${
                language === 'hi-IN' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-charcoal'
              }`}
            >
              हिन्दी
            </button>
            <button
              onClick={() => onLanguageChange('en-IN')}
              className={`px-2.5 py-1 rounded font-medium transition-all ${
                language === 'en-IN' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-charcoal'
              }`}
            >
              English
            </button>
            <button
              onClick={() => onLanguageChange('hinglish')}
              className={`px-2.5 py-1 rounded font-medium transition-all ${
                language === 'hinglish' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-charcoal'
              }`}
            >
              Hinglish
            </button>
          </div>

          {/* Engine indicator */}
          <div className="hidden md:flex items-center gap-1.5 text-xs text-muted bg-white border border-border px-2.5 py-1 rounded-md" title={groqActive ? "Groq LLM Active" : "Deterministic Fallback Active"}>
            {backendStatus === 'connected' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-mono text-[11px] text-primary">{groqActive ? 'Groq AI' : 'Deterministic'}</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span className="font-mono text-[11px]">Connecting</span>
              </>
            )}
          </div>
        </div>

      </div>
    </header>
  );
};
