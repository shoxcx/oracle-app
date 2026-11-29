import { pipeline, env } from '@xenova/transformers';

let transcriber = null;
let loadPromise = null;
let initialized = false;

async function ensureModel(wasmBaseUrl) {
    if (transcriber) return transcriber;
    if (loadPromise) return loadPromise;

    if (!initialized) {
        initialized = true;
        env.allowLocalModels = false;
        env.useBrowserCache = true;
        if (wasmBaseUrl && env.backends?.onnx?.wasm) {
            env.backends.onnx.wasm.wasmPaths = wasmBaseUrl;
            env.backends.onnx.wasm.numThreads = 1;
        }
    }

    loadPromise = pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
        quantized: true
    }).then((pipe) => {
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
            const result = await pipe(audio, {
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
