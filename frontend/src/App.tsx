import React, { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Language } from './types';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LandingPage } from './pages/LandingPage';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import { TrackingPage } from './pages/TrackingPage';
import { WelfarePage } from './pages/WelfarePage';
import { CommunityPulsePage } from './pages/CommunityPulsePage';
import { RouteOptimizerPage } from './pages/RouteOptimizerPage';
import { DigitalTwinPage } from './pages/DigitalTwinPage';

export const App: React.FC = () => {
  const [language, setLanguage] = useState<Language>('hi-IN');

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-background text-charcoal">
        <Navbar language={language} onLanguageChange={setLanguage} />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<LandingPage language={language} />} />
            <Route path="/assistant" element={<VoiceAssistantPage language={language} />} />
            <Route path="/community-pulse" element={<CommunityPulsePage />} />
            <Route path="/route-optimizer" element={<RouteOptimizerPage />} />
            <Route path="/digital-twin" element={<DigitalTwinPage />} />
            <Route path="/track" element={<TrackingPage language={language} />} />
            <Route path="/welfare" element={<WelfarePage language={language} />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  );
};

export default App;
