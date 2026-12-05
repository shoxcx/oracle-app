import { pipeline, env } from '@xenova/transformers';

let transcriber = null;
let loadPromise = null;
let initialized = false;

function normalizeSpeechAudio(audio) {
    if (!audio || !audio.length) return audio;
    let maxAbs = 0;
    for (let i = 0; i < audio.length; i++) {
        const a = Math.abs(audio[i]);
        if (a > maxAbs) maxAbs = a;
    }
    // Amplify quiet desk microphones up to ~0.7 peak without boosting pure digital silence
    if (maxAbs > 0.0008 && maxAbs < 0.45) {
        const gain = Math.min(22, 0.7 / maxAbs);
        const out = new Float32Array(audio.length);
        for (let i = 0; i < audio.length; i++) {
            const v = audio[i] * gain;
            out[i] = v > 1 ? 1 : (v < -1 ? -1 : v);
        }
        return out;
    }
    return audio;
}

async function ensureModel(wasmBaseUrl) {
    if (transcriber) return transcriber;
    if (loadPromise) return loadPromise;

    if (!initialized) {
        initialized = true;
        env.allowLocalModels = false;
        let canCache = false;
        try { canCache = typeof self.caches !== 'undefined'; } catch { canCache = false; }
        env.useBrowserCache = canCache;
        if (wasmBaseUrl && env.backends?.onnx?.wasm) {
            env.backends.onnx.wasm.wasmPaths = wasmBaseUrl;
            env.backends.onnx.wasm.numThreads = 1;
        }
    }

    const loadWhisper = async () => {
        return await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
            quantized: true
        });
    };

    loadPromise = loadWhisper().then((pipe) => {
        transcriber = pipe;
        self.postMessage({ type: 'ready' });
        return pipe;
    }).catch((err) => {
        loadPromise = null;
        self.postMessage({ type: 'error', message: err?.message || 'Erreur chargement modèle vocal' });
        throw err;
    });

    return loadPromise;
}

self.onmessage = async (event) => {
    const { type, id, audio, wasmBaseUrl } = event.data || {};
    if (type === 'init') {
        try {
            await ensureModel(wasmBaseUrl);
        } catch {
            // error already posted
        }
        return;
    }

    if (type === 'transcribe' && audio) {
        try {
            const pipe = await ensureModel(wasmBaseUrl);
            const normalized = normalizeSpeechAudio(audio);
            const result = await pipe(normalized, {
                language: 'french',
                task: 'transcribe',
                chunk_length_s: 15
            });
            const text = String(result?.text || '').trim();
            self.postMessage({ type: 'transcript', id, text });
        } catch (err) {
            self.postMessage({ type: 'transcript_error', id, message: err?.message || 'Erreur transcription' });
        }
    }
};
