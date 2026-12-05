const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

let tinyTranscriber = null;
let tinyLoadPromise = null;
let baseTranscriber = null;
let baseLoadPromise = null;

const LOL_WHISPER_PROMPTS = {
    wake: 'Oracle. Dis Oracle. Oracle stop. Oracle, comment freeze une lane face à Jax ? Quel build, skillshot, slowpush, counter, délai du A, Z, E, R ?',
    question: 'Question League of Legends en français : comment freeze une lane, slowpush, fastpush, cheater recall, tower dive, kite, peel, prio, spacing, Atakhan, dragon, baron, Ahri, Jax, Yasuo, skillshot, build, runes, délai du A, Z, E, R, ultime.',
    stop: 'Oracle stop. Stop. Arrête. Silence.'
};

function normalizeSpeechAudio(audio) {
    if (!audio || !audio.length) return audio;
    // 1. Remove DC offset so quiet room bias doesn't distort trimming or RMS gain
    let mean = 0;
    for (let i = 0; i < audio.length; i++) mean += audio[i];
    mean /= Math.max(1, audio.length);
    const centered = new Float32Array(audio.length);
    let maxAbs = 0;
    for (let i = 0; i < audio.length; i++) {
        const v = audio[i] - mean;
        centered[i] = v;
        const a = v < 0 ? -v : v;
        if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs <= 0.0004) return null;

    // 2. Block-RMS trimming (10ms blocks) with generous margins so isolated clicks don't break bounds and plosives stay intact
    const blockLen = 160;
    const blockRms = [];
    let maxBlockRms = 0;
    for (let i = 0; i < centered.length; i += blockLen) {
        const end = Math.min(centered.length, i + blockLen);
        let sq = 0;
        for (let j = i; j < end; j++) sq += centered[j] * centered[j];
        const r = Math.sqrt(sq / Math.max(1, end - i));
        blockRms.push(r);
        if (r > maxBlockRms) maxBlockRms = r;
    }
    const edgeBlockThresh = Math.max(maxBlockRms * 0.055, 0.0007);
    const sortedBlocks = [...blockRms].sort((a, b) => a - b);
    const noiseFloorEst = sortedBlocks[Math.floor(sortedBlocks.length * 0.2)] || 0;
    // Skip pure flat background hiss before invoking Whisper
    if (maxBlockRms < 0.0025 || (maxBlockRms < Math.max(0.006, noiseFloorEst * 1.45) && maxAbs < 0.015)) {
        return null;
    }
    let firstBlk = blockRms.findIndex(r => r >= edgeBlockThresh);
    if (firstBlk < 0) firstBlk = 0;
    let lastBlk = blockRms.length - 1;
    while (lastBlk > firstBlk && blockRms[lastBlk] < edgeBlockThresh) lastBlk--;

    const leadKeep = 3200; // 200ms before speech onset
    const tailKeep = 2880; // 180ms after speech offset
    const start = Math.max(0, firstBlk * blockLen - leadKeep);
    const end = Math.min(centered.length, (lastBlk + 1) * blockLen + tailKeep);
    const sliced = (end - start >= 3200) ? centered.subarray(start, end) : centered;

    // 3. Active-speech RMS normalization capped cleanly to prevent clipping
    const activeBlocks = blockRms.filter(r => r >= edgeBlockThresh);
    const activeRms = activeBlocks.length
        ? activeBlocks.reduce((a, b) => a + b, 0) / activeBlocks.length
        : maxBlockRms;
    let slicePeak = 0;
    for (let i = 0; i < sliced.length; i++) {
        const a = Math.abs(sliced[i]);
        if (a > slicePeak) slicePeak = a;
    }
    let gain = (activeRms > 0.0004 && activeRms < 0.095) ? Math.min(22, 0.11 / activeRms) : 1;
    if (slicePeak * gain > 0.90) gain = 0.90 / slicePeak;

    // Add 350ms leading + 200ms trailing clean silence so Whisper doesn't chop syllable 0
    const leadZero = 5600;
    const tailZero = 3200;
    const out = new Float32Array(leadZero + sliced.length + tailZero);
    for (let i = 0; i < sliced.length; i++) {
        out[leadZero + i] = sliced[i] * gain;
    }
    return out;
}

function resolveTransformersEntry() {
    const candidates = [
        path.join(__dirname, '..', 'node_modules', '@xenova', 'transformers', 'src', 'transformers.js'),
        path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), '..', 'node_modules', '@xenova', 'transformers', 'src', 'transformers.js')
    ];
    for (const p of candidates) {
        if (fs.existsSync(p)) return p;
    }
    return require.resolve('@xenova/transformers');
}

let smallTranscriber = null;
let smallLoadPromise = null;

function buildWhisperPromptConfig(pipe) {
    try {
        const tok = pipe?.tokenizer;
        const map = tok?.model?.tokens_to_ids;
        if (!tok || !map) return null;
        const startOfPrev = map.get('<|startofprev|>');
        const startOfTranscript = map.get('<|startoftranscript|>');
        const frId = map.get('<|fr|>');
        const transcribeId = map.get('<|transcribe|>');
        const noTsId = map.get('<|notimestamps|>');
        if ([startOfPrev, startOfTranscript, frId, transcribeId, noTsId].some(v => v === undefined)) {
            return null;
        }
        const byMode = {};
        for (const [mKey, pText] of Object.entries(LOL_WHISPER_PROMPTS)) {
            const promptIds = tok.encode(pText, null, { add_special_tokens: false });
            byMode[mKey] = [startOfPrev, ...promptIds, startOfTranscript, frId, transcribeId, noTsId];
        }
        return {
            startOfTranscript,
            decoderInputIds: byMode.question,
            byMode
        };
    } catch {
        return null;
    }
}

async function loadWhisperModel(modelName, cacheDir) {
    const entry = resolveTransformersEntry();
    const { pipeline, env } = await import(pathToFileURL(entry).href);
    if (cacheDir) env.cacheDir = cacheDir;
    env.allowLocalModels = true;
    const pipe = await pipeline('automatic-speech-recognition', modelName, {
        quantized: true,
        session_options: { intraOpNumThreads: 0, interOpNumThreads: 1 }
    });
    pipe._oraclePrompt = buildWhisperPromptConfig(pipe);
    return pipe;
}

async function ensureSmallModel(cacheDir) {
    if (smallTranscriber) return smallTranscriber;
    if (smallLoadPromise) return smallLoadPromise;
    smallLoadPromise = loadWhisperModel('Xenova/whisper-small', cacheDir)
        .then((p) => {
            smallTranscriber = p;
            return p;
        })
        .catch((err) => {
            smallLoadPromise = null;
            throw err;
        });
    return smallLoadPromise;
}

async function ensureBaseModel(cacheDir) {
    if (baseTranscriber) return baseTranscriber;
    if (baseLoadPromise) return baseLoadPromise;
    baseLoadPromise = loadWhisperModel('Xenova/whisper-base', cacheDir)
        .then((p) => {
            baseTranscriber = p;
            return p;
        })
        .catch((err) => {
            baseLoadPromise = null;
            throw err;
        });
    return baseLoadPromise;
}

async function ensureTinyModel(cacheDir) {
    if (tinyTranscriber) return tinyTranscriber;
    if (tinyLoadPromise) return tinyLoadPromise;
    tinyLoadPromise = loadWhisperModel('Xenova/whisper-tiny', cacheDir)
        .then((p) => {
            tinyTranscriber = p;
            return p;
        })
        .catch((err) => {
            tinyLoadPromise = null;
            throw err;
        });
    return tinyLoadPromise;
}

async function ensureModel(cacheDir, mode = 'question') {
    // Use fast whisper-base (~450ms) for instant wake/stop & primary questions, and reserve whisper-small for HQ fallback
    if (mode === 'question_hq') {
        try {
            return await ensureSmallModel(cacheDir);
        } catch (smallErr) {
            console.warn(`[VoiceSTT] whisper-small unavailable (${mode}), falling back to whisper-base:`, smallErr?.message || smallErr);
        }
    }
    try {
        return await ensureBaseModel(cacheDir);
    } catch (baseErr) {
        console.warn(`[VoiceSTT] whisper-base unavailable (${mode}), falling back to whisper-tiny:`, baseErr?.message || baseErr);
        return await ensureTinyModel(cacheDir);
    }
}

async function transcribeWithPrompt(pipe, audioFloat32, maxNewTokens = 56, mode = 'question') {
    const promptKey = mode === 'question_hq' ? 'question' : mode;
    const pCfg = pipe?._oraclePrompt;
    const decIds = pCfg?.byMode?.[promptKey] || pCfg?.decoderInputIds;
    if (pCfg && decIds && pipe.processor && pipe.model?.generate) {
        const proc = await pipe.processor(audioFloat32);
        const outIds = await pipe.model.generate(proc.input_features, {
            decoder_input_ids: decIds,
            max_new_tokens: maxNewTokens
        });
        const seq = Array.isArray(outIds) ? outIds[0] : outIds.tolist()[0];
        const sotIdx = seq.lastIndexOf(pCfg.startOfTranscript);
        const genTokens = sotIdx >= 0 ? seq.slice(sotIdx + 1) : seq;
        return String(pipe.tokenizer.decode(genTokens, { skip_special_tokens: true }) || '').trim();
    }

    const out = await pipe(audioFloat32, {
        language: 'french',
        task: 'transcribe',
        max_new_tokens: maxNewTokens
    });
    return String(out?.text || '').trim();
}

if (process.parentPort) {
    process.parentPort.on('message', async (ev) => {
        const msg = ev.data || {};
        if (msg.type === 'init') {
            try {
                await ensureModel(msg.cacheDir, 'wake');
                process.parentPort.postMessage({ type: 'ready' });
            } catch (err) {
                process.parentPort.postMessage({ type: 'error', message: err?.message || String(err) });
            }
            return;
        }

        if (msg.type === 'transcribe' && (msg.audioBytes || msg.audio)) {
            try {
                const mode = ['stop', 'wake', 'question', 'question_hq'].includes(msg.mode) ? msg.mode : 'question';
                const pipe = await ensureModel(msg.cacheDir, mode);
                let raw;
                if (msg.audioBytes) {
                    const u8 = msg.audioBytes instanceof Uint8Array ? msg.audioBytes : new Uint8Array(msg.audioBytes);
                    if (u8.byteOffset % 4 === 0) {
                        raw = new Float32Array(u8.buffer, u8.byteOffset, Math.floor(u8.byteLength / 4));
                    } else {
                        const copy = new Uint8Array(u8.byteLength);
                        copy.set(u8);
                        raw = new Float32Array(copy.buffer, 0, Math.floor(copy.byteLength / 4));
                    }
                } else {
                    raw = msg.audio instanceof Float32Array ? msg.audio : new Float32Array(msg.audio);
                }
                const normalized = normalizeSpeechAudio(raw);
                if (!normalized) {
                    process.parentPort.postMessage({ type: 'transcript', id: msg.id, text: '' });
                    return;
                }
                const maxTokens = mode === 'stop' ? 20 : (mode === 'wake' ? 40 : 56);
                const text = await transcribeWithPrompt(pipe, normalized, maxTokens, mode);
                if (text) console.log(`[VoiceSTT][${mode}] Heard:`, text);
                process.parentPort.postMessage({ type: 'transcript', id: msg.id, text });
            } catch (err) {
                process.parentPort.postMessage({ type: 'transcript_error', id: msg.id, message: err?.message || String(err) });
            }
        }
    });
}

module.exports = { normalizeSpeechAudio, buildWhisperPromptConfig, transcribeWithPrompt };
