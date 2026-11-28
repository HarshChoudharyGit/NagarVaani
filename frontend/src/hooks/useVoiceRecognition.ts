import { useState, useEffect, useRef, useCallback } from 'react';
import { Language } from '../types';

interface IWindow extends Window {
  webkitSpeechRecognition?: any;
  SpeechRecognition?: any;
}

export type RecordingState = 
  | 'ready_to_listen'
  | 'listening'
  | 'processing'
  | 'asking_info'
  | 'ready_for_review'
  | 'complaint_submitted';

export function useVoiceRecognition(language: Language = 'hi-IN') {
  const [isListening, setIsListening] = useState(false);
  const [recordingState, setRecordingState] = useState<RecordingState>('ready_to_listen');
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isSupported, setIsSupported] = useState(true);
  const [audioLevel, setAudioLevel] = useState<number>(0);

  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Check Web Speech API availability
  useEffect(() => {
    const win = window as unknown as IWindow;
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      setIsSupported(false);
    }
  }, []);

  // Timer effect when listening
  useEffect(() => {
    if (isListening) {
      setDuration(0);
      timerRef.current = setInterval(() => {
        setDuration(d => d + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isListening]);

  // Clean up Web Audio stream
  const stopAudioAnalyser = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  // Start real microphone analyser for live waveform
  const startAudioAnalyser = useCallback(async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        // Normalize between 0 and 100
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();
    } catch (e) {
      // Audio stream is optional visual enhancement; fail silently if user blocked mediaDevices
      console.warn('Microphone audio analyser unavailable:', e);
    }
  }, []);

  const startListening = useCallback(() => {
    setError(null);
    setInterimTranscript('');

    const win = window as unknown as IWindow;
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      setIsSupported(false);
      setError('Browser speech recognition is not supported in this browser. Please use the text input below.');
      return;
    }

    try {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }

      const recognition = new SpeechRecognitionClass();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language === 'hinglish' ? 'hi-IN' : language;

      recognition.onstart = () => {
        setIsListening(true);
        setRecordingState('listening');
        setError(null);
        startAudioAnalyser();
      };

      recognition.onresult = (event: any) => {
        let finalTrans = '';
        let interimTrans = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTrans += event.results[i][0].transcript + ' ';
          } else {
            interimTrans += event.results[i][0].transcript;
          }
        }

        if (finalTrans) {
          setTranscript(prev => (prev ? prev + ' ' + finalTrans : finalTrans).trim());
        }
        setInterimTranscript(interimTrans);
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
          setError('Microphone access was denied. Please allow microphone permissions in your browser or use text input.');
        } else if (event.error === 'no-speech') {
          // ignore silent pause
        } else {
          setError(`Speech recognition notice: ${event.error}. You can also type your complaint.`);
        }
        setIsListening(false);
        stopAudioAnalyser();
      };

      recognition.onend = () => {
        setIsListening(false);
        stopAudioAnalyser();
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch (err: any) {
      console.error('Failed to start speech recognition:', err);
      setError('Could not access microphone. Please use text input.');
      setIsListening(false);
      stopAudioAnalyser();
    }
  }, [language, startAudioAnalyser, stopAudioAnalyser]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      stopAudioAnalyser();
    }
  }, [stopAudioAnalyser]);

  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
    setDuration(0);
    setError(null);
    setRecordingState('ready_to_listen');
    stopAudioAnalyser();
  }, [stopAudioAnalyser]);

  // Enhanced SpeechSynthesis Voice Reader with Indian accent selection
  const speakText = useCallback((text: string, lang: string = 'hi-IN') => {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'en-IN' ? 'en-IN' : 'hi-IN';
      utterance.rate = 0.95;
      utterance.pitch = 1.0;

      // Match best regional voice if available
      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        const targetLangPrefix = lang === 'en-IN' ? 'en' : 'hi';
        const matchedVoice = voices.find(v => 
          (lang === 'hi-IN' && (v.lang.startsWith('hi') || v.name.toLowerCase().includes('hindi') || v.name.toLowerCase().includes('india'))) ||
          (lang === 'en-IN' && (v.lang === 'en-IN' || v.name.toLowerCase().includes('india')))
        );
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }
      }

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('Text-to-speech failed:', e);
    }
  }, []);

  return {
    isListening,
    recordingState,
    setRecordingState,
    transcript,
    setTranscript,
    interimTranscript,
    duration,
    audioLevel,
    error,
    isSupported,
    startListening,
    stopListening,
    resetTranscript,
    speakText,
  };
}
