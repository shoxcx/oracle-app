import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, VolumeX } from 'lucide-react';

function downsampleTo16k(input, inputRate) {
  if (inputRate === 16000) return new Float32Array(input);
  const ratio = inputRate / 16000;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const center = (i + 0.5) * ratio;
    const start = Math.max(0, Math.floor(center - ratio * 0.75));
    const end = Math.min(input.length, Math.ceil(center + ratio * 0.75));
    let weighted = 0;
    let wSum = 0;
    for (let j = start; j < end; j++) {
      const dist = Math.abs(j + 0.5 - center) / (ratio * 0.85);
      const w = Math.max(0.1, 1 - dist);
      weighted += input[j] * w;
      wSum += w;
    }
    out[i] = wSum > 0 ? (weighted / wSum) : 0;
  }
  return out;
}

function normalizeFrench(str) {
  return String(str || '')
    .replace(/[œŒ]/g, 'oe')
    .replace(/[æÆ]/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isStopPhrase(norm) {
  const words = norm.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (/\b(?:oracles?|horacles?|auracles?|o'?\s*ra\s*cl\w*|oh?\s+ra\s*cl\w*|au\s+ra\s*cl\w*|ora[ck]\w*|oaxl\w*|ohak|yorechl\w*)\s*(?:(?:le|la|les|de|du|un|une)\s+)?(?:stop|stope|top|arrete|arretez|silence|coupe|tais\s*toi|ta\s*gueule|chut)\b/i.test(norm)) {
    return true;
  }
  if (/\b(?:stop|stope|arrete|arretez|coupe)\s+(?:oracles?|horacles?|auracles?|ora[ck]\w*)\b/i.test(norm)) {
    return true;
  }
  return (words.length <= 3 && /\b(?:stop|stope|arrete|arretez|silence|chut|tais\s*toi|ta\s*gueule|ferme\s*la|coupe|ca\s+suffit)\b/i.test(norm))
    || (words.length <= 7 && /^(?:ok\s+|eh\s+|stp\s+|merci\s+)?(?:stop|stope|arrete|arretez|silence|chut|tais\s*toi|ta\s*gueule|ferme\s*la|coupe|ca\s+suffit)\b/i.test(norm));
}

function editDistAtMostOne(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; }
    else {
      edits++;
      if (edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else { i++; j++; }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

function phoneticOracleSkeleton(word) {
  return String(word || '')
    .replace(/^h/, '')
    .replace(/eau|au/g, 'o')
    .replace(/qu|ck|k|c(?=[aou])/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[esxdt]+$/g, '');
}

const COMMON_NON_WAKE_WORDS = new Set([
  'merci', 'bonjour', 'salut', 'oui', 'non', 'd accord', 'ok', 'allo', 'coucou', 'pardon',
  'alors', 'moral', 'morale', 'royal', 'royale', 'vocal', 'vocale', 'total', 'totale',
  'local', 'locale', 'normal', 'normale', 'final', 'finale', 'egal', 'ideal', 'canal', 'journal',
  'horaire', 'aurait', 'aura', 'auras', 'auront'
]);

const STANDALONE_WAKE_WORDS = new Set(['oral', 'orale', 'orales', 'orel', 'orelle', 'oreal', 'aurore', 'oreille', 'orac', 'aurale']);

const WAKE_RE = /(?:^|[^a-z0-9])(oracles?|horacles?|auracles?|oracule?s?|orak[el]*s?|oraqu[el]*s?|ora\s*cl\w*|orac\s*l\w*|orac[ea]l\w*|aurac\w*|horac\w*|portacl\w*|pouracl\w*|y?orac\w*|aracl\w*|eracl\w*|iracl\w*|aurale?s?|horale?s?|aur[e]l+e?s?|oaxl\w*|ohak|yorechl\w*|(?:d[iy]s?|dix|et)\s*oracl\w*|o'?\s*ra\s*cl\w*|o[uh]*[,\s]+(?:a[,\s]+)?cl\w*|oh?[,\s]+(?:ra\s*cl\w*|h?acl\w*|rac)|(?:aux?|eau|ou|pour)[,\s]+(?:ra\s*cl\w*|h?acl\w*|racc?[ul]\w*|rac)|(?:d[' ]*y\s*)?aura[,\s]+a?cl\w*|a\s+ra\s*cl\w*|on\s+ra\s*cl\w*|l'?\s*oracl\w*|racc(?:ul|l)\w*)(?=$|[^a-z0-9])/i;

function sliceRemainderFromClean(clean, norm, endInNorm) {
  const afterNorm = norm.slice(endInNorm).replace(/^[\s,.:;!?-]+/, '').trim();
  if (!afterNorm) return '';
  const wordsAfter = afterNorm.split(/\s+/).filter(Boolean).length;
  const rawTokens = clean.split(/\s+/).filter(Boolean);
  if (wordsAfter > 0 && wordsAfter <= rawTokens.length) {
    return rawTokens.slice(rawTokens.length - wordsAfter).join(' ').replace(/^[\s,.:;!?-]+/, '').trim();
  }
  return afterNorm;
}

function matchWakePhrase(clean, norm) {
  const regexMatch = norm.match(WAKE_RE);
  if (regexMatch) {
    const token = regexMatch[1];
    const tokenStart = (regexMatch.index || 0) + regexMatch[0].indexOf(token);
    const remainder = sliceRemainderFromClean(clean, norm, tokenStart + token.length);
    return { matched: true, remainder };
  }

  // Fallback for STT phonetic distortions at the start of an utterance (including standalone/initial "oral/orale/orel/aurore/au rale")
  const clipped = norm.match(/^\s*(?:(?:dis|hey|ok|eh|salut)\s+)?(racl[ea]?s?|aurore|orac|ora|oral[es]?|orel+e?s?|oreal|au\s+rale?s?|aural[es]?|horac\w*|aurac\w*|y?orac\w*|oraqu\w*|oaxl\w*|ohak|yorechl\w*|d\s*y\s*ora\w*)(?:\s*[,.!?-]+\s*|\s+|$)/i);
  if (clipped) {
    const remainder = sliceRemainderFromClean(clean, norm, (clipped.index || 0) + clipped[0].length);
    return { matched: true, remainder };
  }

  // Phonetic skeleton check on word[0..2] OR bigram word[0]+word[1] regardless of sentence length
  const rawTokens = clean.split(/\s+/).filter(Boolean);
  const normWords = rawTokens.map(w => normalizeFrench(w).replace(/[^a-z0-9]/g, ''));
  for (let i = 0; i < Math.min(3, normWords.length); i++) {
    const w = normWords[i];
    if (w.length < 3 || COMMON_NON_WAKE_WORDS.has(w)) continue;
    if (STANDALONE_WAKE_WORDS.has(w)) {
      if (i === 0 || normWords.length <= 2) {
        return { matched: true, remainder: rawTokens.slice(i + 1).join(' ').replace(/^[\s,.:;!?-]+/, '').trim() };
      }
      continue;
    }
    const sk = phoneticOracleSkeleton(w);
    if (editDistAtMostOne(sk, 'orakl') || (w.length >= 4 && editDistAtMostOne(sk, 'orak')) || (w.length >= 4 && editDistAtMostOne(sk, 'orel'))) {
      return { matched: true, remainder: rawTokens.slice(i + 1).join(' ').replace(/^[\s,.:;!?-]+/, '').trim() };
    }
  }
  if (normWords.length >= 2) {
    const joined = phoneticOracleSkeleton(normWords[0] + normWords[1]);
    if ((normWords[0].length + normWords[1].length) >= 4 && (editDistAtMostOne(joined, 'orakl') || editDistAtMostOne(joined, 'orak'))) {
      return { matched: true, remainder: rawTokens.slice(2).join(' ').replace(/^[\s,.:;!?-]+/, '').trim() };
    }
  }
  return { matched: false, remainder: '' };
}

function isWhisperNoiseHallucination(norm) {
  const cleanAlpha = norm.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleanAlpha || cleanAlpha.length < 3) return true;
  if (/^(sous titr\w*|merci d avoir|merci pour votre|merci beaucoup|merci|je vous remercie|amara|abonnez vous|n oubliez pas|a bientot|bye bye|au revoir|bon app\w*|bon a bientot|c est parti|musique|applaudissements|rire|oui|non|ah|oh|uh|euh+|hm+|hum+|bip|bon|ben|voila|et voila|d accord|allo|hein)$/i.test(cleanAlpha)) {
    return true;
  }
  return false;
}

function splitSpeechFirstChunk(text) {
  const clean = String(text || '').trim();
  if (clean.length <= 85) return [clean, ''];
  const punctRe = /([.!?;:]|\s—\s)\s+/g;
  let m;
  while ((m = punctRe.exec(clean)) !== null) {
    const endIdx = m.index + m[1].length;
    if (endIdx >= 18 && endIdx <= 115 && clean.length - endIdx >= 12) {
      return [clean.slice(0, endIdx).trim(), clean.slice(endIdx).trim()];
    }
  }
  const spaceIdx = clean.lastIndexOf(' ', 90);
  if (spaceIdx >= 25 && clean.length - spaceIdx >= 12) {
    return [clean.slice(0, spaceIdx).trim(), clean.slice(spaceIdx + 1).trim()];
  }
  return [clean, ''];
}

export function VoiceOverlay() {
  // Diode states: 'idle' (violet) | 'listening' (green) | 'thinking' (orange) | 'error' (red)
  const [status, setStatus] = useState('idle');
  const [muted, setMuted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micHearing, setMicHearing] = useState(false);
  const [heardHint, setHeardHint] = useState('');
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
  const sensitivityRef = useRef(1);
  const audioCtxRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const heardHintTimerRef = useRef(null);
  const requestSeqRef = useRef(0);
  const jobIdRef = useRef(0);
  const minAcceptJobIdRef = useRef(0);
  const resetVadRef = useRef(false);
  const ignoreMicUntilRef = useRef(0);
  const idleInFlightRef = useRef(false);
  const pendingFinalIdleAudioRef = useRef(null);
  const inSpeechRef = useRef(false);
  const useNativeSttRef = useRef(false);
  const nativeEngineRef = useRef('whisper');
  const pendingJobsRef = useRef(new Map());
  const voiceDragRef = useRef({ down: false, dragging: false, moved: false, startX: 0, startY: 0 });
  const inConversationRef = useRef(false);
  const queuedQuestionsRef = useRef([]);
  const askOracleQuestionRef = useRef(null);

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

  const activeObjectUrlRef = useRef(null);
  const stopAudioPlaybackOnly = useCallback(() => {
    try { window.ipcRenderer?.send('voice:tts-stream-cancel'); } catch {}
    try {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
        activeAudioRef.current = null;
      }
    } catch {}
    try {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    } catch {}
    try { window.speechSynthesis?.cancel(); } catch {}
  }, []);

  const stopEverythingNow = useCallback(() => {
    requestSeqRef.current += 1;
    minAcceptJobIdRef.current = jobIdRef.current + 1;
    resetVadRef.current = true;
    awaitingQuestionRef.current = false;
    inConversationRef.current = false;
    isSpeakingRef.current = false;
    idleInFlightRef.current = false;
    pendingFinalIdleAudioRef.current = null;
    queuedQuestionsRef.current = [];
    inSpeechRef.current = false;
    if (listenTimeoutRef.current) clearTimeout(listenTimeoutRef.current);
    if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);
    try { window.ipcRenderer?.send('voice:stt-stream-reset'); } catch {}
    stopAudioPlaybackOnly();
    setMicHearing(false);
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

  const enterFollowupListening = useCallback(() => {
    if (mutedRef.current) {
      inConversationRef.current = false;
      setStatus('idle');
      scheduleClearPanel(4500);
      return;
    }
    minAcceptJobIdRef.current = jobIdRef.current + 1;
    resetVadRef.current = true;
    pendingFinalIdleAudioRef.current = null;
    ignoreMicUntilRef.current = Date.now() + 200;
    try { window.ipcRenderer?.send('voice:stt-stream-reset'); } catch {}
    awaitingQuestionRef.current = true;
    inConversationRef.current = true;
    if (listenTimeoutRef.current) clearTimeout(listenTimeoutRef.current);
    if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);
    setStatus('listening');
    listenTimeoutRef.current = setTimeout(() => {
      if (awaitingQuestionRef.current) {
        awaitingQuestionRef.current = false;
        inConversationRef.current = false;
        setStatus('idle');
        scheduleClearPanel(1800);
      }
    }, 10000);
  }, [scheduleClearPanel]);

  const speakAnswer = useCallback(async (text, seq, options = {}) => {
    if (seq !== requestSeqRef.current) return;
    stopAudioPlaybackOnly();
    const shouldFollowUp = options?.followUp !== false;

    const finishSpeak = () => {
      if (seq !== requestSeqRef.current) return;
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      const nextQueued = queuedQuestionsRef.current.shift();
      if (nextQueued && !mutedRef.current) {
        askOracleQuestionRef.current?.(nextQueued, { wasConversation: true });
        return;
      }
      if (shouldFollowUp) {
        enterFollowupListening();
      } else {
        inConversationRef.current = false;
        setStatus('idle');
        scheduleClearPanel(3200);
      }
    };

    const playTtsChunk = async (ttsRes) => {
      if (seq !== requestSeqRef.current) return false;
      const b64 = ttsRes?.audioBase64 || ttsRes?.wavBase64;
      const mime = ttsRes?.mimeType || 'audio/wav';
      if (!ttsRes?.ok || !b64) return false;
      const audio = new Audio(`data:${mime};base64,${b64}`);
      activeAudioRef.current = audio;
      if (outputDeviceIdRef.current && typeof audio.setSinkId === 'function') {
        try { await audio.setSinkId(outputDeviceIdRef.current); } catch {}
      }
      if (seq !== requestSeqRef.current) return false;
      isSpeakingRef.current = true;
      setIsSpeaking(true);
      await new Promise((resolve) => {
        audio.onended = resolve;
        audio.onerror = resolve;
        audio.play().catch(resolve);
      });
      return true;
    };

    const playStreamingEdgeTts = async () => {
      if (!window.ipcRenderer || typeof MediaSource === 'undefined' || !MediaSource.isTypeSupported('audio/mpeg')) {
        return false;
      }
      const streamId = `tts_${seq}_${Date.now()}`;
      return await new Promise((resolve) => {
        let settled = false;
        let startedAudio = false;
        let ended = false;
        let playStarted = false;
        const needSinkId = Boolean(outputDeviceIdRef.current && outputDeviceIdRef.current !== 'default' && typeof Audio !== 'undefined');
        let sinkReady = !needSinkId;
        let sb = null;
        const queue = [];
        const ms = new MediaSource();
        const url = URL.createObjectURL(ms);
        activeObjectUrlRef.current = url;
        const audio = new Audio();
        audio.src = url;
        activeAudioRef.current = audio;

        const maybePlay = () => {
          if (settled || playStarted || !sinkReady || !startedAudio) return;
          playStarted = true;
          audio.play().catch(() => {});
        };

        const cleanup = (ok) => {
          if (settled) return;
          settled = true;
          if (!ok) {
            try { window.ipcRenderer.send('voice:tts-stream-cancel'); } catch {}
          }
          try { window.ipcRenderer.removeListener('voice:tts-stream-chunk', onChunk); } catch {}
          try { window.ipcRenderer.removeListener('voice:tts-stream-end', onEnd); } catch {}
          try { window.ipcRenderer.removeListener('voice:tts-stream-error', onErr); } catch {}
          try {
            if (activeObjectUrlRef.current === url) {
              URL.revokeObjectURL(url);
              activeObjectUrlRef.current = null;
            }
          } catch {}
          resolve(ok);
        };

        const pump = () => {
          if (settled || seq !== requestSeqRef.current) return;
          if (!sb || sb.updating) return;
          if (queue.length > 0) {
            try {
              sb.appendBuffer(queue.shift());
            } catch {
              cleanup(startedAudio);
            }
          } else if (ended && ms.readyState === 'open') {
            try { ms.endOfStream(); } catch {}
          }
        };

        const onChunk = (_ev, data) => {
          if (!data || data.streamId !== streamId) return;
          if (seq !== requestSeqRef.current) { cleanup(false); return; }
          const u8 = data.chunk instanceof Uint8Array ? data.chunk : new Uint8Array(data.chunk);
          if (u8.byteLength > 0) {
            queue.push(u8);
            if (!startedAudio) {
              startedAudio = true;
              isSpeakingRef.current = true;
              setIsSpeaking(true);
              maybePlay();
            }
            pump();
          }
        };
        const onEnd = (_ev, data) => {
          if (!data || data.streamId !== streamId) return;
          ended = true;
          pump();
          if (!startedAudio) cleanup(false);
        };
        const onErr = (_ev, data) => {
          if (!data || data.streamId !== streamId) return;
          cleanup(startedAudio);
        };

        audio.onended = () => cleanup(true);
        audio.onerror = () => cleanup(startedAudio);
        audio.onabort = () => cleanup(false);
        audio.onemptied = () => cleanup(false);

        // Start main-process Edge TTS synthesis immediately while MediaSource and setSinkId prepare in parallel
        window.ipcRenderer.on('voice:tts-stream-chunk', onChunk);
        window.ipcRenderer.on('voice:tts-stream-end', onEnd);
        window.ipcRenderer.on('voice:tts-stream-error', onErr);
        window.ipcRenderer.send('voice:tts-stream-start', { streamId, text });

        if (needSinkId && typeof audio.setSinkId === 'function') {
          audio.setSinkId(outputDeviceIdRef.current).catch(() => {}).finally(() => {
            sinkReady = true;
            maybePlay();
          });
        }

        ms.addEventListener('sourceopen', () => {
          if (settled || seq !== requestSeqRef.current) { cleanup(false); return; }
          try {
            sb = ms.addSourceBuffer('audio/mpeg');
            sb.addEventListener('updateend', pump);
            pump();
            maybePlay();
          } catch {
            cleanup(false);
          }
        }, { once: true });

        setTimeout(() => { if (!startedAudio) cleanup(false); }, 3500);
      });
    };

    try {
      // Stream Edge neural MP3 in real time (~200ms to first audio); fallback to full buffer or Web Speech
      if (window.ipcRenderer) {
        const streamedOk = await playStreamingEdgeTts();
        if (seq !== requestSeqRef.current) return;
        if (streamedOk) {
          finishSpeak();
          return;
        }
        const [part1, part2] = splitSpeechFirstChunk(text);
        const res1 = await window.ipcRenderer.invoke('voice:synthesize-tts', part1).catch(() => null);
        if (seq !== requestSeqRef.current) return;
        if (res1?.ok && (res1?.audioBase64 || res1?.wavBase64)) {
          const part2Promise = part2
            ? window.ipcRenderer.invoke('voice:synthesize-tts', part2).catch(() => null)
            : null;
          await playTtsChunk(res1);
          if (seq !== requestSeqRef.current) return;
          if (part2Promise) {
            const res2 = await part2Promise;
            if (seq !== requestSeqRef.current) return;
            await playTtsChunk(res2);
          }
          finishSpeak();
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
      const frVoice = voices.find(v => /vivienne|denise|eloise|julie|hortense|female/i.test(v.name) && v.lang.startsWith('fr'))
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
  }, [enterFollowupListening, scheduleClearPanel, stopAudioPlaybackOnly]);

  const showHeardHint = useCallback((txt) => {
    const t = String(txt || '').trim();
    if (!t) return;
    setHeardHint(t);
    if (heardHintTimerRef.current) clearTimeout(heardHintTimerRef.current);
    heardHintTimerRef.current = setTimeout(() => setHeardHint(''), 2800);
  }, []);

  const askOracleQuestion = useCallback(async (rawQuestion, options = {}) => {
    let cleanQ = String(rawQuestion || '').trim();
    if (!cleanQ) return;
    const fromBargeIn = Boolean(options?.fromBargeIn);
    const wasConversation = Boolean(options?.wasConversation || inConversationRef.current);
    const seq = ++requestSeqRef.current;
    awaitingQuestionRef.current = false;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    stopAudioPlaybackOnly();
    if (listenTimeoutRef.current) clearTimeout(listenTimeoutRef.current);
    if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);

    setErrorMsg('');
    setTranscript(cleanQ);
    setAnswer('');
    setStatus('thinking');

    try {
      if (!window.ipcRenderer) throw new Error('IPC indisponible');

      // Refine question accuracy with Whisper + French LoL prompt when captured via fast Sherpa streaming or wake+question
      if ((options?.upgradeWithSmall || options?.refineWithWhisper) && options?.audioMerged && useNativeSttRef.current) {
        const merged = options.audioMerged;
        const audioBytes = new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
        const hqRes = await window.ipcRenderer.invoke('voice:stt-transcribe', {
          id: ++jobIdRef.current,
          audioBytes,
          mode: 'question'
        }).catch(() => null);
        if (seq !== requestSeqRef.current) return;
        const hqRaw = String(hqRes?.text || '').trim();
        if (hqRes?.ok && hqRaw) {
          const hqWake = matchWakePhrase(hqRaw, normalizeFrench(hqRaw));
          const refined = (hqWake.matched && hqWake.remainder ? hqWake.remainder : hqRaw.replace(/^(?:dis\s+|hey\s+)?(?:oracles?|horacles?|auracles?)[\s,.:;!?-]*/i, '')).trim();
          const refinedAlpha = normalizeFrench(refined).replace(/[^a-z0-9\s]/g, '').trim();
          if (refinedAlpha.length >= 3) {
            cleanQ = refined;
            setTranscript(cleanQ);
          }
        }
      }

      if (normalizeFrench(cleanQ).replace(/[^a-z0-9]/g, '').length < 2) {
        if (wasConversation) enterFollowupListening();
        else { setTranscript(''); setAnswer(''); setStatus('idle'); }
        return;
      }

      const res = await window.ipcRenderer.invoke('voice:ask-lol', cleanQ);
      if (seq !== requestSeqRef.current) return;
      if (res?.inScope === false) {
        const wordCount = normalizeFrench(cleanQ).replace(/[^a-z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
        // Transparent whisper-small rescue if not already retried
        if (!options?.hqRetried && !fromBargeIn && options?.audioMerged && useNativeSttRef.current && wordCount >= 1) {
          const merged = options.audioMerged;
          const audioBytes = new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
          const hqRes = await window.ipcRenderer.invoke('voice:stt-transcribe', {
            id: ++jobIdRef.current,
            audioBytes,
            mode: 'question_hq'
          }).catch(() => null);
          if (seq !== requestSeqRef.current) return;
          const hqRaw = String(hqRes?.text || '').trim();
          const hqStripped = hqRaw.replace(/^(?:dis\s+|hey\s+)?(?:oracles?|horacles?|auracles?)[\s,.:;!?-]*/i, '').trim();
          if (hqRes?.ok && hqStripped && normalizeFrench(hqStripped) !== normalizeFrench(cleanQ)) {
            await askOracleQuestion(hqStripped, { ...options, refineWithWhisper: false, upgradeWithSmall: false, hqRetried: true, wasConversation });
            return;
          }
        }
        // If background noise happened while waiting for follow-up Q2, keep conversation open instead of aborting
        if (wasConversation && wordCount <= 3) {
          enterFollowupListening();
          return;
        }
        inConversationRef.current = false;
        // Ignore short noise/keyboard hallucinations silently instead of spamming off-topic errors
        if (fromBargeIn || wordCount <= 2) {
          setTranscript('');
          setAnswer('');
          setStatus('idle');
          showHeardHint(cleanQ);
          return;
        }
        const reply = res?.answer || 'Je réponds uniquement aux questions sur League of Legends.';
        setAnswer(reply);
        setStatus('idle');
        speakAnswer(reply, seq, { followUp: false });
        return;
      }
      const reply = res?.answer || 'Impossible de répondre pour le moment.';
      const closeAfter = Boolean(res?.endConversation);
      inConversationRef.current = !closeAfter;
      setAnswer(reply);
      setStatus('idle');
      speakAnswer(reply, seq, { followUp: !closeAfter });
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      inConversationRef.current = false;
      setErrorMsg(err?.message || 'Erreur lors de la réponse');
      setStatus('error');
      scheduleClearPanel(3500);
    }
  }, [enterFollowupListening, scheduleClearPanel, showHeardHint, speakAnswer, stopAudioPlaybackOnly]);
  askOracleQuestionRef.current = askOracleQuestion;

  const activateListeningMode = useCallback((options = {}) => {
    const fromVoice = Boolean(options?.fromVoice);
    // Drop stale pre-click Whisper jobs, mouse-click sound, and beep reverb without cutting off speech that already began after "Oracle"
    minAcceptJobIdRef.current = jobIdRef.current + 1;
    if (!fromVoice) {
      resetVadRef.current = true;
      pendingFinalIdleAudioRef.current = null;
      ignoreMicUntilRef.current = Date.now() + 260;
      try { window.ipcRenderer?.send('voice:stt-stream-reset'); } catch {}
    } else {
      if (!inSpeechRef.current) {
        resetVadRef.current = true;
        ignoreMicUntilRef.current = Date.now() + 200;
        try { window.ipcRenderer?.send('voice:stt-stream-reset'); } catch {}
      } else {
        ignoreMicUntilRef.current = 0;
      }
    }
    awaitingQuestionRef.current = true;
    inConversationRef.current = false;
    if (listenTimeoutRef.current) clearTimeout(listenTimeoutRef.current);
    if (clearPanelTimerRef.current) clearTimeout(clearPanelTimerRef.current);
    setErrorMsg('');
    setAnswer('');
    setHeardHint('');
    setTranscript('Écoute active... Parlez maintenant');
    setStatus('listening');
    playWakeBeep();
    try { window.ipcRenderer?.invoke('voice:warm-tts')?.catch(() => {}); } catch {}
    listenTimeoutRef.current = setTimeout(() => {
      if (awaitingQuestionRef.current) {
        awaitingQuestionRef.current = false;
        inConversationRef.current = false;
        setStatus('idle');
        scheduleClearPanel(1500);
      }
    }, 15000);
  }, [playWakeBeep, scheduleClearPanel]);

  const handleTranscriptText = useCallback((rawText, meta = {}) => {
    const clean = String(rawText || '').normalize('NFC').trim();
    if (!clean) return;
    const norm = normalizeFrench(clean);

    // Priority 1: Instant stop phrase ("Oracle stop") interrupts audio + text immediately
    if (isStopPhrase(norm)) {
      stopEverythingNow();
      return;
    }

    // Priority 2: Polite goodbye closing ("Merci Oracle", "C'est bon Oracle")
    if (/^(?:merci(?:\s+beaucoup)?|c\s*est\s+(?:tout|bon)|parfait\s+merci|au\s+revoir)\s+(?:oracles?|horacles?|auracles?|o'?\s*ra\s*cl\w*)[.!?]*$/i.test(norm)
      || /^(?:oracles?|horacles?|auracles?)\s+merci[.!?]*$/i.test(norm)) {
      askOracleQuestion('merci oracle');
      return;
    }

    // Wake-word "Oracle" (regex + French phonetic skeleton matcher across any length sentence)
    const wakeInfo = matchWakePhrase(clean, norm);
    if (wakeInfo.matched) {
      const remainder = wakeInfo.remainder;
      const remAlpha = normalizeFrench(remainder).replace(/[^a-z0-9\s]/g, '').trim();
      // If she was speaking TTS and heard "Oracle" mid-speech, cut her audio immediately so she hears the rest cleanly
      if (meta?.isMidCheck) {
        if (isSpeakingRef.current) {
          requestSeqRef.current += 1;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          stopAudioPlaybackOnly();
          awaitingQuestionRef.current = true;
          inConversationRef.current = true;
          setStatus('listening');
        }
        return;
      }
      if (remAlpha.length >= 4) {
        queuedQuestionsRef.current = [];
        askOracleQuestion(remainder, {
          audioMerged: meta?.audioMerged,
          wasConversation: inConversationRef.current,
          upgradeWithSmall: meta?.mode === 'wake',
          refineWithWhisper: meta?.mode === 'sherpa'
        });
      } else {
        queuedQuestionsRef.current = [];
        activateListeningMode({ fromVoice: true });
      }
      return;
    }

    // Mid-checks only exist for wake-word / stop-phrase detection
    if (meta?.isMidCheck) return;

    // Ignore STT noise artifacts & common Whisper silence hallucinations when no wake word matched
    if (/^(\[.*\]|\(.*\)|♪.*|sous-titr.*|merci d'avoir.*)$/i.test(clean) || isWhisperNoiseHallucination(norm)) return;

    // Active listening, queued follow-up during thinking, OR barge-in while speaking
    const alpha = norm.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = alpha.split(' ').filter(Boolean);
    if (awaitingQuestionRef.current) {
      if (!alpha || alpha.length < 3) return;
      askOracleQuestion(clean, {
        fromBargeIn: false,
        audioMerged: meta?.audioMerged,
        refineWithWhisper: meta?.mode === 'sherpa',
        wasConversation: inConversationRef.current
      });
    } else if (statusRef.current === 'thinking' && !isSpeakingRef.current) {
      if (words.length >= 2 && alpha.length >= 5 && queuedQuestionsRef.current.length < 2) {
        queuedQuestionsRef.current.push(clean);
      }
    } else if (meta?.isBargeIn || isSpeakingRef.current) {
      // Barge-in during TTS requires a real multi-word utterance so noise never cuts her off
      if (words.length < 2 || alpha.length < 8) return;
      queuedQuestionsRef.current = [];
      askOracleQuestion(clean, { fromBargeIn: true, audioMerged: meta?.audioMerged, wasConversation: true });
    } else if (alpha.length >= 4) {
      showHeardHint(clean);
    }
  }, [activateListeningMode, askOracleQuestion, showHeardHint, stopAudioPlaybackOnly, stopEverythingNow]);

  useEffect(() => {
    document.body.style.backgroundColor = 'transparent';
    document.documentElement.style.backgroundColor = 'transparent';

    if (!window.ipcRenderer) return;
    let lastRectsJson = '';
    let rafId = null;
    const publishRects = () => {
      rafId = null;
      const rects = Array.from(document.querySelectorAll('.oracle-voice-interactive'))
        .map(el => el.getBoundingClientRect())
        .filter(r => r.width > 4 && r.height > 4)
        .map(r => ({ left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }));
      const nextJson = JSON.stringify(rects);
      if (nextJson !== lastRectsJson) {
        lastRectsJson = nextJson;
        window.ipcRenderer.send('overlay:set-hit-rects', rects);
      }
    };
    const schedulePublish = () => {
      if (!rafId) rafId = requestAnimationFrame(publishRects);
    };
    publishRects();
    // Watch only childList (not attributes, so micLevel width updates never trigger layout + IPC!)
    const mo = new MutationObserver(schedulePublish);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedulePublish);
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
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', schedulePublish);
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
    let bootTimer = null;
    let worker = null;
    let stream = null;
    let audioCtx = null;
    let highpassFilter = null;
    let processor = null;
    let source = null;
    let muteGain = null;
    let resumeTimer = null;
    let lastAudioCbAt = 0;

    const wasmBaseUrl = new URL('./ort/', window.location.href).href;

    const dispatchAudioRef = { current: null };

    const flushPendingIdleAudio = () => {
      const queued = pendingFinalIdleAudioRef.current;
      if (queued && !cancelled && !isSpeakingRef.current && !idleInFlightRef.current) {
        pendingFinalIdleAudioRef.current = null;
        dispatchAudioRef.current?.(queued, { stopCheckOnly: false, isMidCheck: false });
      }
    };

    const onTranscriptResult = (id, rawText, meta) => {
      if (meta?.isIdleJob) idleInFlightRef.current = false;
      if (cancelled) return;
      if (rawText && !meta?.stopCheckOnly) console.log('[VoiceOverlay] Transcript:', rawText);
      if (!meta?.stopCheckOnly && id < minAcceptJobIdRef.current) {
        flushPendingIdleAudio();
        return;
      }
      if (meta?.stopCheckOnly) {
        const norm = normalizeFrench(rawText || '');
        if (isStopPhrase(norm)) {
          stopEverythingNow();
        }
      } else {
        handleTranscriptText(rawText || '', meta);
      }
      flushPendingIdleAudio();
    };

    const initWasmWorker = () => {
      if (cancelled || worker) return;
      useNativeSttRef.current = false;
      worker = new Worker(new URL('../workers/whisperWorker.js', import.meta.url), { type: 'module' });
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
          idleInFlightRef.current = false;
          setErrorMsg(msg.message || 'Erreur modèle vocal');
          setStatus('error');
          scheduleClearPanel(5000);
          return;
        }
        if (msg.type === 'transcript') {
          const meta = pendingJobsRef.current.get(msg.id);
          pendingJobsRef.current.delete(msg.id);
          onTranscriptResult(msg.id, msg.text || '', meta);
        } else if (msg.type === 'transcript_error') {
          const meta = pendingJobsRef.current.get(msg.id);
          pendingJobsRef.current.delete(msg.id);
          if (meta?.isIdleJob) idleInFlightRef.current = false;
          setErrorMsg(msg.message || 'Erreur reconnaissance vocale');
          setStatus('error');
          scheduleClearPanel(3000);
        }
      };

      worker.postMessage({ type: 'init', wasmBaseUrl });
    };

    const onNativeReady = (_ev, data) => {
      if (cancelled) return;
      useNativeSttRef.current = true;
      nativeEngineRef.current = data?.engine || 'whisper';
      setModelReady(true);
      if (statusRef.current === 'error') {
        setErrorMsg('');
        setStatus('idle');
      }
    };

    const onNativeError = () => {
      if (cancelled) return;
      useNativeSttRef.current = false;
      nativeEngineRef.current = 'wasm';
      initWasmWorker();
    };

    const onNativeStreamEvent = (_ev, msg) => {
      if (cancelled || mutedRef.current || !msg) return;
      if (msg.type === 'vad') {
        setMicHearing(Boolean(msg.active));
        if (msg.active && awaitingQuestionRef.current && listenTimeoutRef.current) {
          clearTimeout(listenTimeoutRef.current);
          listenTimeoutRef.current = setTimeout(() => {
            if (awaitingQuestionRef.current) {
              awaitingQuestionRef.current = false;
              inConversationRef.current = false;
              setStatus('idle');
              scheduleClearPanel(1500);
            }
          }, 9000);
        }
        return;
      }
      if (msg.type === 'partial' && msg.text) {
        const clean = String(msg.text).normalize('NFC').trim();
        const norm = normalizeFrench(clean);
        if (isStopPhrase(norm)) {
          try { window.ipcRenderer?.send('voice:stt-stream-reset'); } catch {}
          stopEverythingNow();
          return;
        }
        if (isSpeakingRef.current && matchWakePhrase(clean, norm).matched) {
          requestSeqRef.current += 1;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          stopAudioPlaybackOnly();
          awaitingQuestionRef.current = true;
          inConversationRef.current = true;
          setStatus('listening');
          return;
        }
        if (awaitingQuestionRef.current && clean.length >= 2) {
          setTranscript(clean);
        }
        return;
      }
      if (msg.type === 'final') {
        if (Date.now() < ignoreMicUntilRef.current) return;
        let audioMerged = null;
        if (msg.audioBytes) {
          const u8 = msg.audioBytes instanceof Uint8Array ? msg.audioBytes : new Uint8Array(msg.audioBytes);
          const aligned = new Uint8Array(u8.byteLength);
          aligned.set(u8);
          audioMerged = new Float32Array(aligned.buffer, 0, Math.floor(aligned.byteLength / 4));
        }
        const rawTxt = String(msg.text || '').normalize('NFC').trim();
        const normTxt = normalizeFrench(rawTxt);

        // 1. If Sherpa matched stop/wake OR we're listening for a question, process immediately (Whisper refines question audio!)
        if (rawTxt && (isStopPhrase(normTxt) || matchWakePhrase(rawTxt, normTxt).matched)) {
          handleTranscriptText(rawTxt, { mode: 'sherpa', audioMerged, isBargeIn: isSpeakingRef.current });
          return;
        }
        if (awaitingQuestionRef.current) {
          if (rawTxt) {
            handleTranscriptText(rawTxt, { mode: 'sherpa', audioMerged, isBargeIn: false });
          } else if (audioMerged && audioMerged.length >= 4400) {
            // Sherpa returned empty on a short question -> let Whisper transcribe the VAD speech segment directly
            askOracleQuestion('...', { audioMerged, refineWithWhisper: true, wasConversation: inConversationRef.current });
          }
          return;
        }
        if (isSpeakingRef.current && rawTxt) {
          handleTranscriptText(rawTxt, { mode: 'sherpa', audioMerged, isBargeIn: true });
          return;
        }

        // 2. Idle wake-word rescue: when Silero VAD caught a brief real speech burst (0.28s..2.8s) that Kroko mangled (e.g. "Pour un cas" or ""),
        // double-check with Whisper (mode: 'wake') so "Oracle" is never missed.
        const words = normTxt.replace(/[^a-z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
        const durMs = Number(msg.durationMs) || (audioMerged ? Math.round((audioMerged.length / 16000) * 1000) : 0);
        if (audioMerged && durMs >= 260 && durMs <= 2800 && words.length <= 4 && !idleInFlightRef.current && window.ipcRenderer) {
          idleInFlightRef.current = true;
          const jobId = ++jobIdRef.current;
          const bytes = new Uint8Array(audioMerged.buffer, audioMerged.byteOffset, audioMerged.byteLength);
          window.ipcRenderer.invoke('voice:stt-transcribe', { id: jobId, audioBytes: bytes, mode: 'wake' }).then((res) => {
            idleInFlightRef.current = false;
            if (cancelled || mutedRef.current || jobId < minAcceptJobIdRef.current) return;
            const wTxt = String(res?.text || '').trim();
            if (res?.ok && wTxt) {
              const wNorm = normalizeFrench(wTxt);
              if (isStopPhrase(wNorm) || matchWakePhrase(wTxt, wNorm).matched) {
                handleTranscriptText(wTxt, { mode: 'wake', audioMerged, isBargeIn: isSpeakingRef.current });
                return;
              }
            }
            if (rawTxt) handleTranscriptText(rawTxt, { mode: 'sherpa', audioMerged, isBargeIn: false });
          }).catch(() => {
            idleInFlightRef.current = false;
            if (rawTxt) handleTranscriptText(rawTxt, { mode: 'sherpa', audioMerged, isBargeIn: false });
          });
          return;
        }

        if (rawTxt) {
          handleTranscriptText(rawTxt, { mode: 'sherpa', audioMerged, isBargeIn: isSpeakingRef.current });
        }
      }
    };

    const initSttEngine = async () => {
      if (cancelled) return;
      if (window.ipcRenderer) {
        try {
          const res = await window.ipcRenderer.invoke('voice:stt-init');
          if (cancelled) return;
          if (res?.ok) {
            useNativeSttRef.current = true;
            if (res.engine) nativeEngineRef.current = res.engine;
            if (res.ready) onNativeReady(null, { engine: res.engine });
            return;
          }
        } catch {}
      }
      initWasmWorker();
    };

    const teardownAudio = () => {
      try { if (resumeTimer) clearInterval(resumeTimer); } catch {}
      resumeTimer = null;
      lastAudioCbAt = 0;
      setMicHearing(false);
      try { processor?.disconnect(); } catch {}
      try { highpassFilter?.disconnect(); } catch {}
      try { source?.disconnect(); } catch {}
      try { muteGain?.disconnect(); } catch {}
      try { audioCtx?.close(); } catch {}
      try { stream?.getTracks().forEach(tr => tr.stop()); } catch {}
      audioCtxRef.current = null;
      mediaStreamRef.current = null;
      processor = null; highpassFilter = null; source = null; muteGain = null; audioCtx = null; stream = null;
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
        // Disable ALL WebRTC APM modules (AEC, NS, AGC) so Chromium Audio Service stays near 0% CPU and gaming headsets aren't attenuated; lightweight software gain handles quiet mics cleanly
        const baseConstraints = { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: preferredMicId ? { ...baseConstraints, deviceId: { exact: preferredMicId } } : baseConstraints
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: baseConstraints });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
          }
        }
        if (cancelled) {
          stream.getTracks().forEach(tr => tr.stop());
          return;
        }
        mediaStreamRef.current = stream;
        const activeTrack = stream.getAudioTracks()[0];
        if (activeTrack) {
          if (mutedRef.current) activeTrack.enabled = false;
          activeTrack.onended = () => {
            if (!cancelled && !mutedRef.current) {
              setTimeout(() => startAudio(inputDeviceIdRef.current), 400);
            }
          };
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        try {
          audioCtx = new Ctx({ sampleRate: 16000 });
        } catch {
          audioCtx = new Ctx();
        }
        audioCtxRef.current = audioCtx;
        if (mutedRef.current) {
          await audioCtx.suspend().catch(() => {});
        } else if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        lastAudioCbAt = Date.now();
        resumeTimer = setInterval(() => {
          if (cancelled || mutedRef.current) return;
          if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
          }
          if (lastAudioCbAt > 0 && (Date.now() - lastAudioCbAt) > 6000) {
            lastAudioCbAt = Date.now();
            startAudio(inputDeviceIdRef.current);
          }
        }, 2500);

        source = audioCtx.createMediaStreamSource(stream);
        highpassFilter = audioCtx.createBiquadFilter();
        highpassFilter.type = 'highpass';
        highpassFilter.frequency.value = 85;
        highpassFilter.Q.value = 0.7;
        const sr = audioCtx.sampleRate || 16000;
        // 2048 samples @ 16kHz = 128ms (~7.8 callbacks/sec instead of 15.6/sec) -> halves main-thread wakeups
        const procBufSize = sr <= 16000 ? 2048 : 4096;
        processor = audioCtx.createScriptProcessor(procBufSize, 1, 1);

        // Simple 1-pole speech-band filter coefficients (~280Hz..3300Hz) for crisp VAD without coloring Whisper audio
        const hpAlpha = Math.exp(-2 * Math.PI * 280 / sr);
        const lpAlpha = Math.exp(-2 * Math.PI * 3300 / sr);
        let vadHpPrevX = 0, vadHpPrevY = 0, vadLpPrev = 0;

        let preRoll = [];
        let speechChunks = [];
        let inSpeech = false;
        let voicedFramesTotal = 0;
        let sustainedFrames = 0;
        let lastVoiceAt = 0;
        let speechStartAt = 0;
        let lastMidCheckAt = 0;
        let lastMeterUiAt = 0;
        let noiseFloor = 0.0009;
        const calibrateUntil = Date.now() + 420;
        let streamBatch = [];
        let streamBatchSamples = 0;
        // Pre-allocated zero-GC ring buffer for silent pre-roll (4 slots * 128ms = ~512ms lead-in)
        const RING_SLOTS = 4;
        const RING_LEN = Math.max(1, Math.floor(procBufSize / (sr / 16000)));
        const streamRing = Array.from({ length: RING_SLOTS }, () => new Float32Array(RING_LEN));
        let streamRingHead = 0;
        let streamRingCount = 0;
        let streamGateOpenUntil = 0;
        let streamWasOpen = false;
        let streamNoiseFloor = 0.0008;

        const sendSherpaBytes = (samplesFloat32) => {
          const u8 = new Uint8Array(samplesFloat32.buffer, samplesFloat32.byteOffset, samplesFloat32.byteLength);
          window.ipcRenderer.send('voice:stt-stream-chunk', { audioBytes: u8 });
        };

        const applySoftGain = (arr, rmsVal, peakVal) => {
          if (rmsVal > 0.00035 && rmsVal < 0.055) {
            const targetGain = Math.min(8.5, 0.075 / rmsVal, peakVal > 0.001 ? (0.88 / peakVal) : 8.5);
            if (targetGain > 1.15) {
              for (let i = 0; i < arr.length; i++) {
                const g = arr[i] * targetGain;
                arr[i] = g > 0.95 ? 0.95 : (g < -0.95 ? -0.95 : g);
              }
            }
          }
          return arr;
        };

        processor.onaudioprocess = (e) => {
          if (cancelled || mutedRef.current) return;
          lastAudioCbAt = Date.now();
          const now = lastAudioCbAt;
          const raw = e.inputBuffer.getChannelData(0);

          // Fast path when Sherpa-ONNX streaming + Silero VAD is active:
          // Zero-allocation RMS pre-gate in silence (0 IPC, 0 ONNX, 0 GC allocations when quiet).
          if (useNativeSttRef.current && nativeEngineRef.current === 'sherpa' && window.ipcRenderer) {
            if (resetVadRef.current) {
              resetVadRef.current = false;
              streamBatch = [];
              streamBatchSamples = 0;
              streamRingHead = 0;
              streamRingCount = 0;
              streamGateOpenUntil = 0;
              streamWasOpen = false;
              setMicHearing(false);
            }
            if (now < ignoreMicUntilRef.current) {
              streamBatch = [];
              streamBatchSamples = 0;
              streamRingHead = 0;
              streamRingCount = 0;
              streamGateOpenUntil = 0;
              streamWasOpen = false;
              return;
            }

            let sumSq = 0;
            let peakAbs = 0;
            for (let i = 0; i < raw.length; i += 4) {
              const v = raw[i];
              const a = v < 0 ? -v : v;
              if (a > peakAbs) peakAbs = a;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / Math.max(1, Math.ceil(raw.length / 4)));

            if ((hoveredRef.current || awaitingQuestionRef.current) && now - lastMeterUiAt > 140) {
              lastMeterUiAt = now;
              setMicLevel(Math.min(100, Math.round(rms * 2400)));
            }

            // Adaptive noise floor (only lowers/tracks while gate is closed)
            if (rms < streamNoiseFloor) {
              streamNoiseFloor = Math.max(0.00025, streamNoiseFloor * 0.85 + rms * 0.15);
            } else if (now > streamGateOpenUntil) {
              streamNoiseFloor = Math.max(0.00025, Math.min(0.008, streamNoiseFloor * 0.96 + Math.min(rms, 0.01) * 0.04));
            }

            const sensScale = Math.max(0.45, Math.min(1.9, Number(sensitivityRef.current) || 1));
            const gateThresh = (awaitingQuestionRef.current
              ? Math.max(0.0012, streamNoiseFloor * 1.85)
              : Math.max(0.0016, streamNoiseFloor * 2.1)) * sensScale;

            if (rms > gateThresh) {
              streamGateOpenUntil = now + 1350;
            }

            const gateOpen = now <= streamGateOpenUntil;
            if (!gateOpen) {
              if (streamWasOpen) {
                streamWasOpen = false;
                const trail = new Float32Array(streamBatchSamples + 11200);
                let off = 0;
                for (const part of streamBatch) {
                  trail.set(part, off);
                  off += part.length;
                }
                streamBatch = [];
                streamBatchSamples = 0;
                sendSherpaBytes(trail);
              }
              // Overwrite pre-allocated ring slot in-place -> 0 allocations in silence
              const slot = streamRing[streamRingHead];
              if (sr === 16000 && raw.length === slot.length) {
                slot.set(raw);
              } else {
                const ds = downsampleTo16k(raw, sr);
                slot.set(ds.subarray(0, Math.min(ds.length, slot.length)));
              }
              streamRingHead = (streamRingHead + 1) % RING_SLOTS;
              if (streamRingCount < RING_SLOTS) streamRingCount++;
              return;
            }

            if (!streamWasOpen) {
              streamWasOpen = true;
              const startIdx = (streamRingHead - streamRingCount + RING_SLOTS) % RING_SLOTS;
              for (let k = 0; k < streamRingCount; k++) {
                const copy = new Float32Array(streamRing[(startIdx + k) % RING_SLOTS]);
                applySoftGain(copy, rms, peakAbs);
                streamBatch.push(copy);
                streamBatchSamples += copy.length;
              }
              streamRingHead = 0;
              streamRingCount = 0;
            }

            const c16 = applySoftGain(downsampleTo16k(raw, sr), rms, peakAbs);
            streamBatch.push(c16);
            streamBatchSamples += c16.length;
            if (streamBatchSamples >= 2048) {
              const out = new Float32Array(streamBatchSamples);
              let off = 0;
              for (const part of streamBatch) {
                out.set(part, off);
                off += part.length;
              }
              streamBatch = [];
              streamBatchSamples = 0;
              sendSherpaBytes(out);
            }
            return;
          }

          if (resetVadRef.current) {
            resetVadRef.current = false;
            preRoll = [];
            speechChunks = [];
            inSpeech = false;
            inSpeechRef.current = false;
            voicedFramesTotal = 0;
            sustainedFrames = 0;
            setMicHearing(false);
          }

          let sumSq = 0;
          let bandSumSq = 0;
          let peakAbs = 0;
          for (let i = 0; i < raw.length; i++) {
            const v = raw[i];
            const a = v < 0 ? -v : v;
            if (a > peakAbs) peakAbs = a;
            sumSq += v * v;
            const hp = hpAlpha * (vadHpPrevY + v - vadHpPrevX);
            vadHpPrevX = v;
            vadHpPrevY = hp;
            const bp = lpAlpha * vadLpPrev + (1 - lpAlpha) * hp;
            vadLpPrev = bp;
            bandSumSq += bp * bp;
          }
          const rms = Math.sqrt(sumSq / Math.max(1, raw.length));
          const bandRms = Math.sqrt(bandSumSq / Math.max(1, raw.length));
          if ((hoveredRef.current || awaitingQuestionRef.current) && now - lastMeterUiAt > 90) {
            lastMeterUiAt = now;
            setMicLevel(Math.min(100, Math.round(rms * 2400)));
          }

          const chunk16 = downsampleTo16k(raw, sr);

          if (now < ignoreMicUntilRef.current) {
            return;
          }

          // Warm calibration at stream start using speech-band energy
          if (now < calibrateUntil && !isSpeakingRef.current && !awaitingQuestionRef.current) {
            noiseFloor = Math.max(0.0004, Math.min(0.012, noiseFloor * 0.65 + bandRms * 0.35));
            preRoll.push(chunk16);
            if (preRoll.length > 12) preRoll.shift();
            return;
          }

          // Continuous adaptive speech-band noise floor
          if (!isSpeakingRef.current) {
            if (bandRms < noiseFloor) {
              noiseFloor = Math.max(0.0004, noiseFloor * 0.85 + bandRms * 0.15);
            } else if (!inSpeech) {
              noiseFloor = Math.max(0.0004, Math.min(0.009, noiseFloor * 0.94 + Math.min(bandRms, 0.012) * 0.06));
            } else if ((now - speechStartAt) > 2200) {
              noiseFloor = Math.max(0.0004, Math.min(0.012, noiseFloor * 0.94 + Math.min(bandRms, 0.016) * 0.06));
            }
          }

          const sensScale = Math.max(0.45, Math.min(1.9, Number(sensitivityRef.current) || 1));
          const baseFloor = (isSpeakingRef.current
            ? Math.max(0.0055, noiseFloor * 3.1)
            : Math.max(0.0024, Math.min(0.016, noiseFloor * 2.4))) * sensScale;
          const crest = rms > 0.0001 ? (peakAbs / rms) : 99;
          const voiced = bandRms > baseFloor || (rms > baseFloor * 1.45 && crest < 6.5);
          const isSustainedVowel = voiced && crest < 7.5;

          const dispatchAudio = (arrList, options = {}) => {
            const stopCheckOnly = Boolean(options?.stopCheckOnly);
            const isMidCheck = Boolean(options?.isMidCheck);
            const isBargeIn = Boolean(options?.isBargeIn);
            const isIdleJob = !stopCheckOnly && !awaitingQuestionRef.current && !isBargeIn;
            if (isIdleJob && idleInFlightRef.current) {
              if (!isMidCheck) {
                pendingFinalIdleAudioRef.current = arrList;
              }
              return;
            }
            let tot = 0;
            for (const c of arrList) tot += c.length;
            if (tot < 4000) return; // ~250ms
            const merged = new Float32Array(tot);
            let offset = 0;
            for (const c of arrList) {
              merged.set(c, offset);
              offset += c.length;
            }
            const id = ++jobIdRef.current;
            const mode = stopCheckOnly ? 'stop' : ((isIdleJob || isMidCheck) ? 'wake' : 'question');
            const meta = {
              stopCheckOnly,
              isIdleJob,
              isMidCheck,
              isBargeIn,
              mode,
              audioMerged: (!stopCheckOnly && !isMidCheck) ? merged : null
            };
            let idleFailsafe = null;
            if (isIdleJob) {
              idleInFlightRef.current = true;
              idleFailsafe = setTimeout(() => {
                idleInFlightRef.current = false;
                flushPendingIdleAudio();
              }, 8000);
            }

            if (useNativeSttRef.current && window.ipcRenderer) {
              const audioBytes = new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
              window.ipcRenderer.invoke('voice:stt-transcribe', { id, audioBytes, mode }).then((res) => {
                if (idleFailsafe) clearTimeout(idleFailsafe);
                if (res?.ok) {
                  onTranscriptResult(id, res.text || '', meta);
                } else {
                  if (isIdleJob) idleInFlightRef.current = false;
                  if (res?.error && /unavailable|exited|stopped/i.test(res.error)) {
                    initWasmWorker();
                  }
                  flushPendingIdleAudio();
                }
              }).catch(() => {
                if (idleFailsafe) clearTimeout(idleFailsafe);
                if (isIdleJob) idleInFlightRef.current = false;
                flushPendingIdleAudio();
              });
              return;
            }

            if (!worker) {
              if (idleFailsafe) clearTimeout(idleFailsafe);
              if (isIdleJob) idleInFlightRef.current = false;
              return;
            }
            if (idleFailsafe) clearTimeout(idleFailsafe);
            pendingJobsRef.current.set(id, meta);
            worker.postMessage({ type: 'transcribe', id, audio: merged, wasmBaseUrl }, [merged.buffer]);
          };
          dispatchAudioRef.current = dispatchAudio;

          if (voiced) {
            if (!inSpeech) {
              inSpeech = true;
              inSpeechRef.current = true;
              voicedFramesTotal = 0;
              sustainedFrames = 0;
              setMicHearing(true);
              speechStartAt = now;
              lastMidCheckAt = now;
              speechChunks = [...preRoll];
            }
            voicedFramesTotal += 1;
            if (isSustainedVowel) sustainedFrames += 1;
            lastVoiceAt = now;
            speechChunks.push(chunk16);

            // Keep post-wake listening alive while the user is actively speaking
            if (awaitingQuestionRef.current && listenTimeoutRef.current) {
              clearTimeout(listenTimeoutRef.current);
              listenTimeoutRef.current = setTimeout(() => {
                if (awaitingQuestionRef.current) {
                  awaitingQuestionRef.current = false;
                  inConversationRef.current = false;
                  setStatus('idle');
                  scheduleClearPanel(1500);
                }
              }, 9000);
            }

            // Rolling stop & "Oracle" wake barge-in check during TTS playback
            if (isSpeakingRef.current && voicedFramesTotal >= 4 && sustainedFrames >= 2 && (now - lastMidCheckAt) > 780) {
              lastMidCheckAt = now;
              dispatchAudio(speechChunks.slice(-36), { stopCheckOnly: false, isMidCheck: true, isBargeIn: true });
            }
            const maxUtteranceMs = awaitingQuestionRef.current ? 9500 : 6000;
            if ((now - speechStartAt) > maxUtteranceMs) {
              inSpeech = false;
              inSpeechRef.current = false;
              const okFrames = awaitingQuestionRef.current
                ? (voicedFramesTotal >= 3 && sustainedFrames >= 2)
                : (voicedFramesTotal >= 4 && sustainedFrames >= 2);
              voicedFramesTotal = 0;
              sustainedFrames = 0;
              setMicHearing(false);
              const done = speechChunks;
              speechChunks = [];
              if (okFrames) dispatchAudio(done, { stopCheckOnly: false, isMidCheck: false, isBargeIn: isSpeakingRef.current });
            }
          } else if (inSpeech) {
            speechChunks.push(chunk16);
            // Snappy 240ms commit on brief wake calls ("Oracle"), longer once asking full multi-clause questions
            const spokenSoFarMs = now - speechStartAt;
            const silenceCommitMs = awaitingQuestionRef.current ? 520 : (spokenSoFarMs > 1050 ? 480 : 240);
            if ((now - lastVoiceAt) >= silenceCommitMs) {
              inSpeech = false;
              inSpeechRef.current = false;
              const okFrames = awaitingQuestionRef.current
                ? (voicedFramesTotal >= 3 && sustainedFrames >= 2)
                : (voicedFramesTotal >= 4 && sustainedFrames >= 2);
              voicedFramesTotal = 0;
              sustainedFrames = 0;
              setMicHearing(false);
              const done = speechChunks;
              speechChunks = [];
              if (okFrames) dispatchAudio(done, { stopCheckOnly: false, isMidCheck: false, isBargeIn: isSpeakingRef.current });
            }
          } else {
            preRoll.push(chunk16);
            if (preRoll.length > 12) preRoll.shift();
          }
        };

        // Keep ScriptProcessor alive cleanly through zero-gain sink after stripping <85Hz breath/hum
        muteGain = audioCtx.createGain();
        muteGain.gain.value = 0;
        source.connect(highpassFilter);
        highpassFilter.connect(processor);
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
      if (cancelled) return;
      initSttEngine();
      if (window.ipcRenderer) {
        try {
          const s = await window.ipcRenderer.invoke('app:get-settings');
          if (cancelled) return;
          if (s?.voiceInputDeviceId) inputDeviceIdRef.current = s.voiceInputDeviceId;
          if (s?.voiceOutputDeviceId) outputDeviceIdRef.current = s.voiceOutputDeviceId;
          if (s?.voiceSensitivity !== undefined) sensitivityRef.current = Number(s.voiceSensitivity) || 1;
        } catch {}
      }
      if (!cancelled) await startAudio(inputDeviceIdRef.current);
    };

    // Slight defer prevents React StrictMode double-mount from spawning duplicate workers/streams in dev
    bootTimer = setTimeout(boot, 60);

    const onDeviceChange = () => {
      if (!cancelled && !mutedRef.current) startAudio(inputDeviceIdRef.current);
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', onDeviceChange);

    const onSettingsUpdated = (_ev, data) => {
      if (!data) return;
      const nextIn = data.voiceInputDeviceId || '';
      const nextOut = data.voiceOutputDeviceId || '';
      outputDeviceIdRef.current = nextOut;
      if (data.voiceSensitivity !== undefined) sensitivityRef.current = Number(data.voiceSensitivity) || 1;
      if (nextIn !== inputDeviceIdRef.current) {
        inputDeviceIdRef.current = nextIn;
        startAudio(nextIn);
      }
    };
    if (window.ipcRenderer) {
      window.ipcRenderer.on('voice:settings-updated', onSettingsUpdated);
      window.ipcRenderer.on('voice:stt-ready', onNativeReady);
      window.ipcRenderer.on('voice:stt-error', onNativeError);
      window.ipcRenderer.on('voice:stt-stream-event', onNativeStreamEvent);
    }

    return () => {
      cancelled = true;
      if (bootTimer) clearTimeout(bootTimer);
      if (heardHintTimerRef.current) clearTimeout(heardHintTimerRef.current);
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDeviceChange);
      if (window.ipcRenderer) {
        window.ipcRenderer.removeListener('voice:settings-updated', onSettingsUpdated);
        window.ipcRenderer.removeListener('voice:stt-ready', onNativeReady);
        window.ipcRenderer.removeListener('voice:stt-error', onNativeError);
        window.ipcRenderer.removeListener('voice:stt-stream-event', onNativeStreamEvent);
      }
      teardownAudio();
      try { worker?.terminate(); } catch {}
      stopAudioPlaybackOnly();
    };
  }, [handleTranscriptText, scheduleClearPanel, stopAudioPlaybackOnly, stopEverythingNow]);

  useEffect(() => {
    const ctx = audioCtxRef.current;
    const ms = mediaStreamRef.current;
    if (muted) {
      try { window.ipcRenderer?.send('voice:stt-stream-reset'); } catch {}
      try { ms?.getAudioTracks().forEach(tr => { tr.enabled = false; }); } catch {}
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    } else {
      try { ms?.getAudioTracks().forEach(tr => { tr.enabled = true; }); } catch {}
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
  }, [muted]);

  const diodeColorClass = status === 'error'
    ? 'bg-rose-500 shadow-[0_0_12px_rgba(239,68,68,0.95)]'
    : status === 'thinking'
      ? 'bg-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.95)] animate-pulse'
      : status === 'listening'
        ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.95)] animate-pulse'
        : `bg-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.85)]${micHearing ? ' ring-2 ring-purple-300/90 scale-125 shadow-[0_0_16px_rgba(192,132,252,0.95)]' : ''}`;

  const statusLabel = muted
    ? 'Micro en pause'
    : status === 'error'
      ? 'Erreur vocale'
      : status === 'thinking'
        ? 'Oracle réfléchit...'
        : status === 'listening'
          ? (inConversationRef.current ? 'Suite... parlez directement' : 'Oracle vous écoute...')
          : modelReady
            ? 'Oracle (Dites "Oracle" ou clic droit)'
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
        onContextMenu={(e) => {
          e.preventDefault();
          if (muted) setMuted(false);
          if (isSpeaking) {
            requestSeqRef.current += 1;
            isSpeakingRef.current = false;
            setIsSpeaking(false);
            stopAudioPlaybackOnly();
            enterFollowupListening();
          } else if (status === 'thinking' || status === 'listening') {
            stopEverythingNow();
          } else {
            activateListeningMode();
          }
        }}
        className="oracle-voice-interactive pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-[#090c14]/95 border border-white/15 shadow-lg transition-all cursor-grab active:cursor-grabbing"
        onClick={() => {
          if (voiceDragRef.current.moved) return;
          if (isSpeaking || status === 'thinking' || status === 'listening') {
            stopEverythingNow();
          } else {
            setMuted(m => {
              const next = !m;
              if (next) setMicHearing(false);
              return next;
            });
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

      {!showPanel && heardHint && (
        <div className="oracle-voice-interactive pointer-events-auto max-w-[300px] px-2.5 py-1 rounded-xl bg-[#080b12]/80 border border-white/10 text-[10px] text-white/60 italic truncate">
          Entendu : &laquo; {heardHint} &raquo;
        </div>
      )}

      {/* Lightweight Transcription & Answer Overlay Card */}
      {showPanel && (
        <div
          onMouseDown={beginVoicePointerDown}
          onPointerDown={beginVoicePointerDown}
          className="oracle-voice-interactive pointer-events-auto w-[340px] bg-[#080b12]/95 border border-white/15 rounded-2xl px-3.5 py-2.5 shadow-2xl flex flex-col gap-1.5 animate-in fade-in slide-in-from-top-2 duration-200 cursor-grab active:cursor-grabbing"
        >
          {transcript && (
            <div className="text-[11px] text-white/65 italic leading-snug line-clamp-2 flex items-center justify-between gap-2">
              <span className="truncate">&laquo; {transcript} &raquo;</span>
              {status === 'listening' && (
                <span className="w-12 h-1.5 rounded-full bg-white/15 overflow-hidden shrink-0">
                  <span className="block h-full bg-emerald-400 transition-all duration-75" style={{ width: `${Math.min(100, micLevel)}%` }} />
                </span>
              )}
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
            <span>{status === 'listening' && inConversationRef.current ? 'Discussion ouverte • Parlez' : 'Coach LoL Vocal'}</span>
            <span>&laquo; Oracle stop &raquo; pour couper</span>
          </div>
        </div>
      )}
    </div>
  );
}
