import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, VolumeX } from 'lucide-react';

function downsampleTo16k(input, inputRate) {
  if (inputRate === 16000) return input;
  const ratio = inputRate / 16000;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] || 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] || s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

function normalizeFrench(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function VoiceOverlay() {
  // Diode states: 'idle' (violet) | 'listening' (green) | 'thinking' (orange) | 'error' (red)
  const [status, setStatus] = useState('idle');
  const [muted, setMuted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [answer, setAnswer] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);

  const workerRef = useRef(null);
  const mutedRef = useRef(false);
  const hoveredRef = useRef(false);
  const statusRef = useRef('idle');
  const isSpeakingRef = useRef(false);
  const awaitingQuestionRef = useRef(false);
  const listenTimeoutRef = useRef(null);
  const clearPanelTimerRef = useRef(null);
  const activeAudioRef = useRef(null);
  const inputDeviceIdRef = useRef('');
  const outputDeviceIdRef = useRef('');
  const requestSeqRef = useRef(0);
  const jobIdRef = useRef(0);
  const pendingJobsRef = useRef(new Map());
  const voiceDragRef = useRef({ down: false, dragging: false, moved: false, startX: 0, startY: 0 });

  mutedRef.current = muted;
  hoveredRef.current = hovered;
  statusRef.current = status;

  const scheduleClearPanel = useCallback((delayMs = 4500) => {
    if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);
    clearPanelTimerRef.current = setTimeout(() => {
      if (!awaitingQuestionRef.current && !isSpeakingRef.current && statusRef.current !== 'thinking') {
        setTranscript('');
        setAnswer('');
        setErrorMsg('');
      }
    }, delayMs);
  }, []);

  const stopAudioPlaybackOnly = useCallback(() => {
    try {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
        activeAudioRef.current = null;
      }
    } catch {}
    try { window.speechSynthesis?.cancel(); } catch {}
  }, []);

  const stopEverythingNow = useCallback(() => {
    requestSeqRef.current += 1;
    awaitingQuestionRef.current = false;
    isSpeakingRef.current = false;
    if (listenTimeoutRef.current) clearTimeout(listenTimeoutRef.current);
    if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);
    stopAudioPlaybackOnly();
    setIsSpeaking(false);
    setTranscript('');
    setAnswer('');
    setErrorMsg('');
    setStatus('idle');
  }, [stopAudioPlaybackOnly]);

  const playWakeBeep = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
      setTimeout(() => { try { ctx.close(); } catch {} }, 300);
    } catch {}
  }, []);

  const speakAnswer = useCallback(async (text, seq) => {
    if (seq !== requestSeqRef.current) return;
    stopAudioPlaybackOnly();

    const finishSpeak = () => {
      if (seq !== requestSeqRef.current) return;
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setStatus('idle');
      scheduleClearPanel(4500);
    };

    try {
      // Prefer WinRT French WAV routed via setSinkId so the chosen speaker/headset device is respected
      if (window.ipcRenderer) {
        const ttsRes = await window.ipcRenderer.invoke('voice:synthesize-tts', text).catch(() => null);
        if (seq !== requestSeqRef.current) return;
        if (ttsRes?.ok && ttsRes?.wavBase64) {
          const audio = new Audio(`data:audio/wav;base64,${ttsRes.wavBase64}`);
          activeAudioRef.current = audio;
          if (outputDeviceIdRef.current && typeof audio.setSinkId === 'function') {
            try { await audio.setSinkId(outputDeviceIdRef.current); } catch {}
          }
          isSpeakingRef.current = true;
          setIsSpeaking(true);
          audio.onended = finishSpeak;
          audio.onerror = finishSpeak;
          await audio.play();
          return;
        }
      }

      if (!window.speechSynthesis) {
        finishSpeak();
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'fr-FR';
      utter.rate = 1.06;
      const voices = window.speechSynthesis.getVoices() || [];
      const frVoice = voices.find(v => /hortense|paul|julie/i.test(v.name) && v.lang.startsWith('fr'))
        || voices.find(v => v.lang.startsWith('fr'));
      if (frVoice) utter.voice = frVoice;

      isSpeakingRef.current = true;
      setIsSpeaking(true);
      utter.onend = finishSpeak;
      utter.onerror = finishSpeak;
      window.speechSynthesis.speak(utter);
    } catch {
      finishSpeak();
    }
  }, [scheduleClearPanel, stopAudioPlaybackOnly]);

  const askOracleQuestion = useCallback(async (rawQuestion) => {
    const cleanQ = String(rawQuestion || '').trim();
    if (!cleanQ) return;
    const seq = ++requestSeqRef.current;
    awaitingQuestionRef.current = false;
    if (listenTimeoutRef.current) clearTimeout(listenTimeoutRef.current);
    if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);

    setErrorMsg('');
    setTranscript(cleanQ);
    setAnswer('');
    setStatus('thinking');

    try {
      if (!window.ipcRenderer) throw new Error('IPC indisponible');
      const res = await window.ipcRenderer.invoke('voice:ask-lol', cleanQ);
      if (seq !== requestSeqRef.current) return;
      const reply = res?.answer || 'Impossible de répondre pour le moment.';
      setAnswer(reply);
      setStatus('idle');
      speakAnswer(reply, seq);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(err?.message || 'Erreur lors de la réponse');
      setStatus('error');
      scheduleClearPanel(3500);
    }
  }, [scheduleClearPanel, speakAnswer]);

  const handleTranscriptText = useCallback((rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    const norm = normalizeFrench(clean);

    // Priority 1: Instant stop phrase ("Oracle stop") interrupts audio + text immediately
    if (/\b(?:oracles?|horacles?|auracles?|o\s*racle)\s*(?:stop|stope|top|arrete|silence|coupe)\b/i.test(norm) || /^stop$/i.test(norm)) {
      stopEverythingNow();
      return;
    }

    // Ignore STT noise artifacts from empty audio
    if (/^(\[.*\]|\(.*\)|sous-titres.*)$/i.test(clean)) return;

    // Wake-word "Oracle" (including common Whisper-tiny French phonetic variants)
    const wakeRe = /\b(oracles?|horacles?|auracles?|orac|aurac|o\s+racl\w*|oh?\s+racl\w*)\b/i;
    const wakeMatch = norm.match(wakeRe);
    if (wakeMatch) {
      const idx = norm.lastIndexOf(wakeMatch[0]);
      const remainder = clean.slice(idx + wakeMatch[0].length).replace(/^[\s,.:;!?-]+/, '').trim();
      if (remainder.length >= 4) {
        askOracleQuestion(remainder);
      } else {
        awaitingQuestionRef.current = true;
        if (listenTimeoutRef.current) clearTimeout(listenTimeoutRef.current);
        if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);
        setErrorMsg('');
        setAnswer('');
        setTranscript('Écoute active...');
        setStatus('listening');
        playWakeBeep();
        listenTimeoutRef.current = setTimeout(() => {
          if (awaitingQuestionRef.current) {
            awaitingQuestionRef.current = false;
            setStatus('idle');
            scheduleClearPanel(1500);
          }
        }, 9000);
      }
      return;
    }

    // Active listening after wake-word -> treat spoken sentence as question
    if (awaitingQuestionRef.current) {
      askOracleQuestion(clean);
    }
  }, [askOracleQuestion, playWakeBeep, scheduleClearPanel, stopEverythingNow]);

  useEffect(() => {
    document.body.style.backgroundColor = 'transparent';
    document.documentElement.style.backgroundColor = 'transparent';

    if (!window.ipcRenderer) return;
    const publishRects = () => {
      const rects = Array.from(document.querySelectorAll('.oracle-voice-interactive'))
        .map(el => el.getBoundingClientRect())
        .filter(r => r.width > 4 && r.height > 4)
        .map(r => ({ left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }));
      window.ipcRenderer.send('overlay:set-hit-rects', rects);
    };
    publishRects();
    const mo = new MutationObserver(() => publishRects());
    mo.observe(document.body, { childList: true, subtree: true, attributes: true });
    const rectIv = setInterval(publishRects, 250);
    let lastIgnoring = null;
    const syncMouseIgnore = (e) => {
      if (voiceDragRef.current.dragging) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const interactive = Boolean(el && el.closest('.oracle-voice-interactive'));
      const nextIgnore = !interactive;
      if (nextIgnore !== lastIgnoring) {
        lastIgnoring = nextIgnore;
        window.ipcRenderer.send('window:set-ignore-mouse-events-sync', nextIgnore, nextIgnore ? { forward: true } : undefined);
      }
    };
    const onDocLeave = () => {
      if (voiceDragRef.current.dragging) return;
      lastIgnoring = true;
      window.ipcRenderer.send('window:set-ignore-mouse-events-sync', true, { forward: true });
    };
    const onGlobalMove = (e) => {
      const st = voiceDragRef.current;
      if (!st.down || st.dragging) return;
      if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) >= 5) {
        st.dragging = true;
        st.moved = true;
        window.ipcRenderer.send('window:set-ignore-mouse-events-sync', false);
        window.ipcRenderer.send('voice:drag-start');
      }
    };
    const endVoiceDrag = () => {
      const st = voiceDragRef.current;
      if (!st.down && !st.dragging) return;
      const wasDragging = st.dragging;
      st.down = false;
      st.dragging = false;
      if (wasDragging && window.ipcRenderer) {
        window.ipcRenderer.send('voice:drag-end');
        setTimeout(() => { st.moved = false; }, 120);
      }
    };
    window.addEventListener('pointermove', syncMouseIgnore, true);
    window.addEventListener('mousemove', syncMouseIgnore, true);
    window.addEventListener('pointerover', syncMouseIgnore, true);
    window.addEventListener('pointermove', onGlobalMove, true);
    window.addEventListener('mousemove', onGlobalMove, true);
    window.addEventListener('pointerup', endVoiceDrag, true);
    window.addEventListener('mouseup', endVoiceDrag, true);
    window.addEventListener('blur', endVoiceDrag);
    document.addEventListener('mouseleave', onDocLeave);
    window.ipcRenderer.on('overlay:force-end-drag', endVoiceDrag);
    return () => {
      mo.disconnect();
      clearInterval(rectIv);
      window.removeEventListener('pointermove', syncMouseIgnore, true);
      window.removeEventListener('mousemove', syncMouseIgnore, true);
      window.removeEventListener('pointerover', syncMouseIgnore, true);
      window.removeEventListener('pointermove', onGlobalMove, true);
      window.removeEventListener('mousemove', onGlobalMove, true);
      window.removeEventListener('pointerup', endVoiceDrag, true);
      window.removeEventListener('mouseup', endVoiceDrag, true);
      window.removeEventListener('blur', endVoiceDrag);
      document.removeEventListener('mouseleave', onDocLeave);
      window.ipcRenderer.removeListener('overlay:force-end-drag', endVoiceDrag);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stream = null;
    let audioCtx = null;
    let processor = null;
    let source = null;
    let muteGain = null;
    let resumeTimer = null;

    const wasmBaseUrl = new URL('./ort/', window.location.href).href;
    const worker = new Worker(new URL('../workers/whisperWorker.js', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (ev) => {
      if (cancelled) return;
      const msg = ev.data || {};
      if (msg.type === 'ready') {
        setModelReady(true);
        if (statusRef.current === 'error') {
          setErrorMsg('');
          setStatus('idle');
        }
        return;
      }
      if (msg.type === 'error') {
        setErrorMsg(msg.message || 'Erreur modèle vocal');
        setStatus('error');
        scheduleClearPanel(5000);
        return;
      }
      if (msg.type === 'transcript') {
        const meta = pendingJobsRef.current.get(msg.id);
        pendingJobsRef.current.delete(msg.id);
        if (meta?.stopCheckOnly) {
          const norm = normalizeFrench(msg.text || '');
          if (/\b(?:oracles?|horacles?|auracles?)\s*(?:stop|stope|top|arrete|silence|coupe)\b/i.test(norm)) {
            stopEverythingNow();
          }
        } else {
          handleTranscriptText(msg.text || '');
        }
      } else if (msg.type === 'transcript_error') {
        pendingJobsRef.current.delete(msg.id);
        setErrorMsg(msg.message || 'Erreur reconnaissance vocale');
        setStatus('error');
        scheduleClearPanel(3000);
      }
    };

    worker.postMessage({ type: 'init', wasmBaseUrl });

    const teardownAudio = () => {
      try { if (resumeTimer) clearInterval(resumeTimer); } catch {}
      resumeTimer = null;
      try { processor?.disconnect(); } catch {}
      try { source?.disconnect(); } catch {}
      try { muteGain?.disconnect(); } catch {}
      try { audioCtx?.close(); } catch {}
      try { stream?.getTracks().forEach(tr => tr.stop()); } catch {}
      processor = null; source = null; muteGain = null; audioCtx = null; stream = null;
    };

    const startAudio = async (preferredMicId = '') => {
      teardownAudio();
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setErrorMsg('Capture audio non supportée');
          setStatus('error');
          scheduleClearPanel(5000);
          return;
        }
        const baseConstraints = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: preferredMicId ? { ...baseConstraints, deviceId: { exact: preferredMicId } } : baseConstraints
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: baseConstraints });
        }
        if (cancelled) {
          stream.getTracks().forEach(tr => tr.stop());
          return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        resumeTimer = setInterval(() => {
          if (audioCtx && audioCtx.state === 'suspended' && !mutedRef.current) {
            audioCtx.resume().catch(() => {});
          }
        }, 1500);

        source = audioCtx.createMediaStreamSource(stream);
        processor = audioCtx.createScriptProcessor(4096, 1, 1);

        let preRoll = [];
        let speechChunks = [];
        let inSpeech = false;
        let lastVoiceAt = 0;
        let speechStartAt = 0;
        let lastMidCheckAt = 0;
        let lastMeterUiAt = 0;

        processor.onaudioprocess = (e) => {
          if (cancelled || mutedRef.current) return;
          const raw = e.inputBuffer.getChannelData(0);
          let sumSq = 0;
          for (let i = 0; i < raw.length; i++) sumSq += raw[i] * raw[i];
          const rms = Math.sqrt(sumSq / Math.max(1, raw.length));
          const now = Date.now();
          if (hoveredRef.current && now - lastMeterUiAt > 120) {
            lastMeterUiAt = now;
            setMicLevel(Math.min(100, Math.round(rms * 1400)));
          }

          const threshold = isSpeakingRef.current ? 0.022 : 0.0045;
          const chunk16 = downsampleTo16k(new Float32Array(raw), audioCtx.sampleRate);

          const dispatchAudio = (arrList, stopCheckOnly = false) => {
            let tot = 0;
            for (const c of arrList) tot += c.length;
            if (tot < 5600) return; // ~350ms
            const merged = new Float32Array(tot);
            let offset = 0;
            for (const c of arrList) {
              merged.set(c, offset);
              offset += c.length;
            }
            const id = ++jobIdRef.current;
            pendingJobsRef.current.set(id, { stopCheckOnly });
            worker.postMessage({ type: 'transcribe', id, audio: merged, wasmBaseUrl }, [merged.buffer]);
          };

          if (rms > threshold) {
            if (!inSpeech) {
              inSpeech = true;
              speechStartAt = now;
              lastMidCheckAt = now;
              speechChunks = [...preRoll];
            }
            lastVoiceAt = now;
            speechChunks.push(chunk16);

            // Rolling check every ~1.7s during TTS playback so "Oracle stop" reacts immediately
            if (isSpeakingRef.current && (now - lastMidCheckAt) > 1700) {
              lastMidCheckAt = now;
              dispatchAudio(speechChunks.slice(-14), true);
            }
            if ((now - speechStartAt) > 8500) {
              inSpeech = false;
              const done = speechChunks;
              speechChunks = [];
              dispatchAudio(done, isSpeakingRef.current);
            }
          } else if (inSpeech) {
            speechChunks.push(chunk16);
            if ((now - lastVoiceAt) >= 650) {
              inSpeech = false;
              const done = speechChunks;
              speechChunks = [];
              dispatchAudio(done, false);
            }
          } else {
            preRoll.push(chunk16);
            if (preRoll.length > 3) preRoll.shift();
          }
        };

        // Keep ScriptProcessor alive cleanly through zero-gain sink
        muteGain = audioCtx.createGain();
        muteGain.gain.value = 0;
        source.connect(processor);
        processor.connect(muteGain);
        muteGain.connect(audioCtx.destination);
      } catch {
        if (!cancelled) {
          setErrorMsg('Micro refusé ou introuvable (choisissez un micro dans Settings)');
          setStatus('error');
          scheduleClearPanel(5000);
        }
      }
    };

    const boot = async () => {
      if (window.ipcRenderer) {
        try {
          const s = await window.ipcRenderer.invoke('app:get-settings');
          if (s?.voiceInputDeviceId) inputDeviceIdRef.current = s.voiceInputDeviceId;
          if (s?.voiceOutputDeviceId) outputDeviceIdRef.current = s.voiceOutputDeviceId;
        } catch {}
      }
      await startAudio(inputDeviceIdRef.current);
    };
    boot();

    const onSettingsUpdated = (_ev, data) => {
      if (!data) return;
      const nextIn = data.voiceInputDeviceId || '';
      const nextOut = data.voiceOutputDeviceId || '';
      outputDeviceIdRef.current = nextOut;
      if (nextIn !== inputDeviceIdRef.current) {
        inputDeviceIdRef.current = nextIn;
        startAudio(nextIn);
      }
    };
    if (window.ipcRenderer) window.ipcRenderer.on('voice:settings-updated', onSettingsUpdated);

    return () => {
      cancelled = true;
      if (window.ipcRenderer) window.ipcRenderer.removeListener('voice:settings-updated', onSettingsUpdated);
      teardownAudio();
      try { worker.terminate(); } catch {}
      stopAudioPlaybackOnly();
    };
  }, [handleTranscriptText, scheduleClearPanel, stopAudioPlaybackOnly, stopEverythingNow]);

  const diodeColorClass = status === 'error'
    ? 'bg-rose-500 shadow-[0_0_12px_rgba(239,68,68,0.95)]'
    : status === 'thinking'
      ? 'bg-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.95)] animate-pulse'
      : status === 'listening'
        ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.95)] animate-pulse'
        : 'bg-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.85)]';

  const statusLabel = muted
    ? 'Micro en pause'
    : status === 'error'
      ? 'Erreur vocale'
      : status === 'thinking'
        ? 'Oracle réfléchit...'
        : status === 'listening'
          ? 'Oracle vous écoute...'
          : modelReady
            ? 'Oracle (Dites "Oracle")'
            : 'Chargement IA vocale...';

  const showPanel = Boolean(transcript || answer || errorMsg || status === 'listening' || status === 'thinking');

  const beginVoicePointerDown = (e) => {
    if (e.button !== 0) return;
    if (voiceDragRef.current.down) return;
    voiceDragRef.current = { down: true, dragging: false, moved: false, startX: e.clientX, startY: e.clientY };
    if (window.ipcRenderer) window.ipcRenderer.send('window:set-ignore-mouse-events-sync', false);
  };

  return (
    <div className="w-full h-full flex flex-col items-end p-2.5 bg-transparent select-none pointer-events-none gap-2">
      {/* Discreet Top-Right Diode Pill */}
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onMouseDown={beginVoicePointerDown}
        onPointerDown={beginVoicePointerDown}
        className="oracle-voice-interactive pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-[#090c14]/85 backdrop-blur-md border border-white/15 shadow-lg transition-all cursor-grab active:cursor-grabbing"
        onClick={() => {
          if (voiceDragRef.current.moved) return;
          if (isSpeaking || status === 'thinking' || status === 'listening') {
            stopEverythingNow();
          } else {
            setMuted(m => !m);
          }
        }}
        title={statusLabel}
      >
        <span className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${muted ? 'bg-gray-500' : diodeColorClass}`} />
        {(hovered || showPanel || muted) && (
          <span className="text-[10px] font-bold text-white/85 tracking-wide flex items-center gap-1.5 pr-0.5">
            {muted ? <MicOff size={11} className="text-gray-400" /> : isSpeaking ? <VolumeX size={11} className="text-rose-300" /> : <Mic size={11} className="text-white/70" />}
            <span>{statusLabel}</span>
            {hovered && !muted && (
              <span className="w-6 h-1.5 rounded-full bg-white/15 overflow-hidden inline-block">
                <span className="block h-full bg-emerald-400 transition-all duration-100" style={{ width: `${Math.min(100, micLevel)}%` }} />
              </span>
            )}
          </span>
        )}
      </div>

      {/* Lightweight Transcription & Answer Overlay Card */}
      {showPanel && (
        <div
          onMouseDown={beginVoicePointerDown}
          onPointerDown={beginVoicePointerDown}
          className="oracle-voice-interactive pointer-events-auto w-[340px] bg-[#080b12]/90 backdrop-blur-md border border-white/15 rounded-2xl px-3.5 py-2.5 shadow-2xl flex flex-col gap-1.5 animate-in fade-in slide-in-from-top-2 duration-200 cursor-grab active:cursor-grabbing"
        >
          {transcript && (
            <div className="text-[11px] text-white/65 italic leading-snug line-clamp-2">
              &laquo; {transcript} &raquo;
            </div>
          )}
          {answer && (
            <div className="text-xs font-medium text-white/95 leading-relaxed">
              {answer}
            </div>
          )}
          {errorMsg && (
            <div className="text-[11px] font-semibold text-rose-300 leading-snug">
              {errorMsg}
            </div>
          )}
          <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[9px] font-bold uppercase tracking-wider text-white/40">
            <span>Coach LoL Vocal</span>
            <span>&laquo; Oracle stop &raquo; pour couper</span>
          </div>
        </div>
      )}
    </div>
  );
}
