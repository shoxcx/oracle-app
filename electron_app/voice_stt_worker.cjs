const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const KROKO_REPO_BASE = 'https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-fr-kroko-2025-08-06/resolve/main';
const SILERO_VAD_URL = 'https://github.com/snakers4/silero-vad/raw/master/src/silero_vad/data/silero_vad.onnx';

const DEFAULT_HOTWORDS = [
    ['oracle', 2.2], ['stop', 2.0], ['arrete', 1.8], ['arrête', 1.8],
    ['freeze', 2.2], ['slowpush', 2.4], ['fastpush', 2.2], ['cheater recall', 2.2],
    ['skillshot', 2.2], ['skillshots', 2.4], ['atakhan', 2.5], ['baron', 2.0],
    ['nashor', 2.2], ['heraut', 2.0], ['carapateur', 2.2], ['dragon', 2.0],
    ['facecheck', 2.2], ['kite', 2.2], ['kiting', 2.2], ['peel', 2.2],
    ['prio', 2.2], ['spacing', 2.2], ['tower dive', 2.2], ['dive', 2.0],
    ['invade', 2.2], ['splitpush', 2.2], ['roaming', 2.2], ['build', 1.8],
    ['contrer', 1.8], ['counter', 1.8], ['passif', 1.8], ['ultime', 1.8],
    ['lane', 1.8], ['runes', 1.8], ['anti heal', 2.0], ['letalite', 2.0],
    ['ahri', 2.3], ['jax', 2.3], ['thresh', 2.3], ['yasuo', 2.4], ['yone', 2.2],
    ['qiyana', 2.2], ['hwei', 2.2], ['aatrox', 2.2], ['zed', 2.1], ['jinx', 2.2],
    ['lux', 2.0], ['lee sin', 2.2], ['katarina', 2.2], ['darius', 2.1], ['garen', 2.0],
    ['akali', 2.2], ['viego', 2.2], ['kaisa', 2.2], ['syndra', 2.2], ['viktor', 2.1],
    ['orianna', 2.1], ['caitlyn', 2.2], ['ezreal', 2.2], ['lucian', 2.1], ['vayne', 2.1],
    ['ekko', 2.1], ['sylas', 2.1], ['mordekaiser', 2.1], ['malphite', 2.1], ['leona', 2.1],
    ['nautilus', 2.1], ['blitzcrank', 2.1], ['pyke', 2.1], ['briar', 2.2], ['ambessa', 2.2],
    ['mel', 2.1], ['yunara', 2.2], ['irelia', 2.1], ['riven', 2.1], ['fiora', 2.1],
    ['camille', 2.1], ['draven', 2.1], ['aphelios', 2.1], ['zeri', 2.1], ['sejuani', 2.1]
];

const LOL_WHISPER_PROMPTS = {
    wake: 'Oracle. Dis-moi Oracle. Oracle stop.',
    question: 'Oracle. League of Legends : Qiyana, Hwei, Thresh, Aatrox, Ahri, Jax, Yasuo, Yone, Zed, Katarina, Lux, Jinx, Lee Sin, Briar, Naafiri, Kai\'Sa, Atakhan, Baron Nashor, Dragon, Carapateur, runes, build, passif, ultime, skillshots, freeze, slowpush, prio.',
    stop: 'Oracle stop. Stop. Arrête.'
};

let sherpaPkg = null;
let sherpaRecognizer = null;
let sherpaVad = null;
let sherpaInitPromise = null;
let sherpaLoadFailed = false;
let activeStream = null;
let activeSpeech = false;
let activeSpeechChunks = [];
let preRollRing = [];
let vadLeftover = new Float32Array(0);
let lastPartialEmitAt = 0;
let lastPartialText = '';
let currentChampionNames = [];

let baseTranscriber = null;
let baseLoadPromise = null;
let smallTranscriber = null;
let smallLoadPromise = null;
let tinyTranscriber = null;
let tinyLoadPromise = null;

function resolveSherpaPkg() {
    if (sherpaPkg) return sherpaPkg;
    const candidates = [
        () => require('sherpa-onnx-node'),
        () => require(path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), '..', 'node_modules', 'sherpa-onnx-node')),
        () => require(path.join(__dirname, '..', 'node_modules', 'sherpa-onnx-node'))
    ];
    for (const loader of candidates) {
        try {
            const mod = loader();
            if (mod && mod.OnlineRecognizer && mod.Vad) {
                sherpaPkg = mod;
                return sherpaPkg;
            }
        } catch { }
    }
    return null;
}

function getSherpaDir(cacheDir) {
    if (!cacheDir) return path.join(__dirname, 'sherpa-models');
    return path.join(path.dirname(cacheDir), 'sherpa-models');
}

async function downloadFileAtomic(url, dest) {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 256) return dest;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = `${dest}.tmp_${process.pid}_${Date.now()}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${path.basename(dest)}`);
    const ab = await res.arrayBuffer();
    fs.writeFileSync(tmp, Buffer.from(ab));
    try {
        if (fs.existsSync(dest)) fs.unlinkSync(dest);
    } catch { }
    fs.renameSync(tmp, dest);
    return dest;
}

function encodeBpePhrase(phrase, vocabSet) {
    const clean = String(phrase || '').replace(/['’]/g, ' ').trim().toLowerCase();
    if (!clean) return null;
    const sp = '▁' + clean.replace(/\s+/g, '▁');
    const pieces = [];
    let i = 0;
    while (i < sp.length) {
        let matched = null;
        for (let len = Math.min(16, sp.length - i); len >= 1; len--) {
            const sub = sp.slice(i, i + len);
            if (vocabSet.has(sub)) {
                matched = sub;
                break;
            }
        }
        if (!matched) {
            const ch = sp[i];
            if (vocabSet.has(ch)) matched = ch;
            else return null;
        }
        pieces.push(matched);
        i += matched.length;
    }
    return pieces.length ? pieces.join(' ') : null;
}

function writeHotwordsFile(modelDir, extraChamps = []) {
    const tokensPath = path.join(modelDir, 'tokens.txt');
    const hotwordsPath = path.join(modelDir, 'hotwords_bpe.txt');
    if (!fs.existsSync(tokensPath)) return null;
    const lines = fs.readFileSync(tokensPath, 'utf8').split(/\r?\n/).filter(Boolean);
    const vocabSet = new Set(lines.map(l => l.split(' ')[0]));
    const seen = new Set();
    const out = [];

    for (const [term, score] of DEFAULT_HOTWORDS) {
        const key = term.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const enc = encodeBpePhrase(term, vocabSet);
        if (enc) out.push(`${enc} :${score}`);
    }
    for (const chName of extraChamps) {
        const key = String(chName || '').trim().toLowerCase();
        if (!key || key.length < 3 || seen.has(key)) continue;
        seen.add(key);
        const enc = encodeBpePhrase(key, vocabSet);
        if (enc) out.push(`${enc} :1.8`);
    }
    fs.writeFileSync(hotwordsPath, out.join('\n'), 'utf8');
    return hotwordsPath;
}

function createSherpaRecognizer(sherpa, modelDir) {
    // numThreads: 1 avoids ONNX Runtime thread-pool spin-wait (~3x less CPU than numThreads: 2).
    // greedy_search avoids BPE standalone-space hotword corruption while Whisper handles high-accuracy LoL Q&A.
    return new sherpa.OnlineRecognizer({
        featConfig: { sampleRate: 16000, featureDim: 80 },
        modelConfig: {
            transducer: {
                encoder: path.join(modelDir, 'encoder.onnx'),
                decoder: path.join(modelDir, 'decoder.onnx'),
                joiner: path.join(modelDir, 'joiner.onnx')
            },
            tokens: path.join(modelDir, 'tokens.txt'),
            numThreads: 1,
            provider: 'cpu',
            debug: 0,
            modelType: 'zipformer2'
        },
        decodingMethod: 'greedy_search',
        maxActivePaths: 4,
        enableEndpoint: 0
    });
}

async function ensureSherpaEngine(cacheDir) {
    if (sherpaRecognizer && sherpaVad) return { recognizer: sherpaRecognizer, vad: sherpaVad };
    if (sherpaLoadFailed) return null;
    if (sherpaInitPromise) return sherpaInitPromise;

    const sherpa = resolveSherpaPkg();
    if (!sherpa) {
        sherpaLoadFailed = true;
        return null;
    }

    sherpaInitPromise = (async () => {
        try {
            const sherpaDir = getSherpaDir(cacheDir);
            const modelDir = path.join(sherpaDir, 'fr-kroko');
            const vadPath = path.join(sherpaDir, 'silero_vad.onnx');
            await Promise.all([
                downloadFileAtomic(`${KROKO_REPO_BASE}/encoder.onnx`, path.join(modelDir, 'encoder.onnx')),
                downloadFileAtomic(`${KROKO_REPO_BASE}/decoder.onnx`, path.join(modelDir, 'decoder.onnx')),
                downloadFileAtomic(`${KROKO_REPO_BASE}/joiner.onnx`, path.join(modelDir, 'joiner.onnx')),
                downloadFileAtomic(`${KROKO_REPO_BASE}/tokens.txt`, path.join(modelDir, 'tokens.txt')),
                downloadFileAtomic(SILERO_VAD_URL, vadPath)
            ]);

            sherpaRecognizer = createSherpaRecognizer(sherpa, modelDir);
            sherpaVad = new sherpa.Vad({
                sileroVad: {
                    model: vadPath,
                    threshold: 0.30,
                    minSilenceDuration: 0.55,
                    minSpeechDuration: 0.12,
                    windowSize: 512,
                    maxSpeechDuration: 9.5
                },
                sampleRate: 16000,
                numThreads: 1,
                provider: 'cpu',
                debug: 0
            }, 30);

            console.log('[VoiceSTT] Sherpa-ONNX Kroko-FR (1t greedy) + Silero VAD ready');
            return { recognizer: sherpaRecognizer, vad: sherpaVad };
        } catch (err) {
            console.warn('[VoiceSTT] Sherpa-ONNX init unavailable, falling back:', err?.message || err);
            sherpaInitPromise = null;
            return null;
        }
    })();
    return sherpaInitPromise;
}

function resetStreamingState() {
    if (sherpaVad) {
        try { sherpaVad.reset(); } catch { }
    }
    activeStream = null;
    activeSpeech = false;
    activeSpeechChunks = [];
    preRollRing = [];
    vadLeftover = new Float32Array(0);
    lastPartialEmitAt = 0;
    lastPartialText = '';
}

function appendFloat32(a, b) {
    if (!a || !a.length) return b;
    if (!b || !b.length) return a;
    const out = new Float32Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
}

function transcribeWithSherpaOneShot(rec, audioFloat32) {
    if (!rec || !audioFloat32 || audioFloat32.length < 1600) return '';
    const stream = rec.createStream();
    const headPad = new Float32Array(4800);
    const tailPad = new Float32Array(12800);
    stream.acceptWaveform({ sampleRate: 16000, samples: headPad });
    for (let i = 0; i < audioFloat32.length; i += 1600) {
        stream.acceptWaveform({
            sampleRate: 16000,
            samples: audioFloat32.subarray(i, Math.min(audioFloat32.length, i + 1600))
        });
        while (rec.isReady(stream)) rec.decode(stream);
    }
    stream.acceptWaveform({ sampleRate: 16000, samples: tailPad });
    while (rec.isReady(stream)) rec.decode(stream);
    stream.inputFinished();
    while (rec.isReady(stream)) rec.decode(stream);
    return String(rec.getResult(stream)?.text || '').trim();
}

function normalizeSpeechAudio(audio) {
    if (!audio || !audio.length) return audio;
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
    if (maxAbs <= 0.00025) return null;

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
    const sortedBlocks = [...blockRms].sort((a, b) => a - b);
    const noiseFloorEst = sortedBlocks[Math.floor(sortedBlocks.length * 0.1)] || 0;
    const p95BlockRms = sortedBlocks[Math.min(sortedBlocks.length - 1, Math.floor(sortedBlocks.length * 0.95))] || maxBlockRms;
    const edgeBlockThresh = Math.max(p95BlockRms * 0.05, noiseFloorEst * 1.4, 0.0005);
    if (maxBlockRms < 0.0012 || (maxBlockRms < Math.max(0.003, noiseFloorEst * 1.18) && maxAbs < 0.008)) {
        return null;
    }
    let firstBlk = blockRms.findIndex(r => r >= edgeBlockThresh);
    if (firstBlk < 0) firstBlk = 0;
    let lastBlk = blockRms.length - 1;
    while (lastBlk > firstBlk && blockRms[lastBlk] < edgeBlockThresh) lastBlk--;

    const leadKeep = 4800;
    const tailKeep = 3840;
    const start = Math.max(0, firstBlk * blockLen - leadKeep);
    const end = Math.min(centered.length, (lastBlk + 1) * blockLen + tailKeep);
    const sliced = (end - start >= 2400) ? centered.subarray(start, end) : centered;

    const activeBlocks = blockRms.filter(r => r >= edgeBlockThresh);
    const activeRms = activeBlocks.length
        ? activeBlocks.reduce((a, b) => a + b, 0) / activeBlocks.length
        : maxBlockRms;
    const absSamples = [];
    for (let i = 0; i < sliced.length; i += 4) absSamples.push(Math.abs(sliced[i]));
    absSamples.sort((a, b) => a - b);
    const p99Peak = absSamples[Math.min(absSamples.length - 1, Math.floor(absSamples.length * 0.99))] || 0.01;
    let gain = (activeRms > 0.0003 && activeRms < 0.13) ? Math.min(24, 0.15 / activeRms) : 1;
    if (p99Peak * gain > 0.92) gain = 0.92 / Math.max(0.001, p99Peak);

    const leadZero = 4800;
    const tailZero = 3200;
    const out = new Float32Array(leadZero + sliced.length + tailZero);
    for (let i = 0; i < sliced.length; i++) {
        const scaled = sliced[i] * gain;
        out[leadZero + i] = scaled > 0.98 ? 0.98 : (scaled < -0.98 ? -0.98 : scaled);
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
        return { startOfTranscript, decoderInputIds: byMode.question, byMode };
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
        // Cap ONNX thread pool to 1 thread to prevent ORT spin-wait CPU spikes
        session_options: { intraOpNumThreads: 1, interOpNumThreads: 1 }
    });
    pipe._oraclePrompt = buildWhisperPromptConfig(pipe);
    return pipe;
}

async function ensureBaseModel(cacheDir) {
    if (baseTranscriber) return baseTranscriber;
    if (baseLoadPromise) return baseLoadPromise;
    baseLoadPromise = loadWhisperModel('Xenova/whisper-base', cacheDir)
        .then((p) => { baseTranscriber = p; return p; })
        .catch((err) => { baseLoadPromise = null; throw err; });
    return baseLoadPromise;
}

async function ensureSmallModel(cacheDir) {
    if (smallTranscriber) return smallTranscriber;
    if (smallLoadPromise) return smallLoadPromise;
    smallLoadPromise = loadWhisperModel('Xenova/whisper-small', cacheDir)
        .then((p) => { smallTranscriber = p; return p; })
        .catch((err) => { smallLoadPromise = null; throw err; });
    return smallLoadPromise;
}

async function ensureTinyModel(cacheDir) {
    if (tinyTranscriber) return tinyTranscriber;
    if (tinyLoadPromise) return tinyLoadPromise;
    tinyLoadPromise = loadWhisperModel('Xenova/whisper-tiny', cacheDir)
        .then((p) => { tinyTranscriber = p; return p; })
        .catch((err) => { tinyLoadPromise = null; throw err; });
    return tinyLoadPromise;
}

async function ensureWhisperFallback(cacheDir) {
    try {
        return await ensureBaseModel(cacheDir);
    } catch {
        return await ensureTinyModel(cacheDir);
    }
}

async function transcribeWithPrompt(pipe, audioFloat32, maxNewTokens = 48, mode = 'question') {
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
    const out = await pipe(audioFloat32, { language: 'french', task: 'transcribe', max_new_tokens: maxNewTokens });
    return String(out?.text || '').trim();
}

function decodeAudioBytes(msg) {
    if (msg.audioBytes) {
        const u8 = msg.audioBytes instanceof Uint8Array ? msg.audioBytes : new Uint8Array(msg.audioBytes);
        if (u8.byteOffset % 4 === 0) {
            return new Float32Array(u8.buffer, u8.byteOffset, Math.floor(u8.byteLength / 4));
        }
        const copy = new Uint8Array(u8.byteLength);
        copy.set(u8);
        return new Float32Array(copy.buffer, 0, Math.floor(copy.byteLength / 4));
    }
    return msg.audio instanceof Float32Array ? msg.audio : new Float32Array(msg.audio);
}

const STREAM_HEAD_PAD = new Float32Array(4800);
const STREAM_TAIL_PAD = new Float32Array(18000);

function concatChunks(chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    if (total === 0) return new Float32Array(0);
    const out = new Float32Array(total);
    let off = 0;
    for (const c of chunks) {
        out.set(c, off);
        off += c.length;
    }
    return out;
}

function handleStreamChunk(chunkFloat32) {
    if (!sherpaVad || !sherpaRecognizer) return;
    vadLeftover = appendFloat32(vadLeftover, chunkFloat32);

    while (vadLeftover.length >= 512) {
        const win = vadLeftover.subarray(0, 512);
        vadLeftover = vadLeftover.subarray(512);
        const winCopy = new Float32Array(win);

        sherpaVad.acceptWaveform(winCopy);
        const detected = sherpaVad.isDetected();

        if (detected && !activeSpeech) {
            activeSpeech = true;
            lastPartialText = '';
            lastPartialEmitAt = 0;
            activeStream = sherpaRecognizer.createStream();
            activeSpeechChunks = [];
            if (preRollRing.length < 6) {
                activeStream.acceptWaveform({ sampleRate: 16000, samples: STREAM_HEAD_PAD });
            }
            for (const pr of preRollRing) {
                activeStream.acceptWaveform({ sampleRate: 16000, samples: pr });
                activeSpeechChunks.push(pr);
            }
            preRollRing = [];
            process.parentPort.postMessage({ type: 'vad', active: true });
        }

        if (activeSpeech && activeStream) {
            activeStream.acceptWaveform({ sampleRate: 16000, samples: winCopy });
            if (activeSpeechChunks.length < 320) activeSpeechChunks.push(winCopy);
            while (sherpaRecognizer.isReady(activeStream)) {
                sherpaRecognizer.decode(activeStream);
            }
            const now = Date.now();
            if (now - lastPartialEmitAt >= 140) {
                lastPartialEmitAt = now;
                const partial = String(sherpaRecognizer.getResult(activeStream)?.text || '').trim();
                if (partial && partial !== lastPartialText) {
                    lastPartialText = partial;
                    process.parentPort.postMessage({ type: 'partial', text: partial });
                }
            }
        } else {
            preRollRing.push(winCopy);
            if (preRollRing.length > 12) preRollRing.shift();
        }

        while (!sherpaVad.isEmpty()) {
            // Pass false to front() and copy samples BEFORE pop() to avoid C++ external-buffer use-after-free
            const seg = sherpaVad.front(false);
            const segCopy = seg?.samples?.length ? new Float32Array(seg.samples) : null;
            sherpaVad.pop();
            let finalText = '';
            if (activeStream) {
                activeStream.acceptWaveform({ sampleRate: 16000, samples: STREAM_TAIL_PAD });
                while (sherpaRecognizer.isReady(activeStream)) {
                    sherpaRecognizer.decode(activeStream);
                }
                activeStream.inputFinished();
                while (sherpaRecognizer.isReady(activeStream)) {
                    sherpaRecognizer.decode(activeStream);
                }
                finalText = String(sherpaRecognizer.getResult(activeStream)?.text || '').trim();
            } else if (segCopy && segCopy.length) {
                finalText = transcribeWithSherpaOneShot(sherpaRecognizer, segCopy);
            }
            const capturedAudio = activeSpeechChunks.length > 0 ? concatChunks(activeSpeechChunks) : segCopy;
            activeStream = null;
            activeSpeech = false;
            activeSpeechChunks = [];
            lastPartialText = '';
            if (process.parentPort) {
                process.parentPort.postMessage({ type: 'vad', active: false });
                if (finalText || (capturedAudio && capturedAudio.length >= 4400)) {
                    const audioBytes = capturedAudio && capturedAudio.length
                        ? Buffer.from(capturedAudio.buffer, capturedAudio.byteOffset, capturedAudio.byteLength)
                        : null;
                    process.parentPort.postMessage({
                        type: 'final',
                        text: finalText,
                        audioBytes,
                        durationMs: capturedAudio ? Math.round((capturedAudio.length / 16000) * 1000) : 0
                    });
                }
            }
        }
    }
}

if (process.parentPort) {
    process.parentPort.on('message', async (ev) => {
        const msg = ev.data || {};
        if (msg.type === 'init') {
            try {
                if (Array.isArray(msg.championNames) && msg.championNames.length) {
                    currentChampionNames = msg.championNames;
                }
                const sherpaReady = await ensureSherpaEngine(msg.cacheDir);
                if (sherpaReady) {
                    process.parentPort.postMessage({ type: 'ready', engine: 'sherpa' });
                    return;
                }
                await ensureWhisperFallback(msg.cacheDir);
                process.parentPort.postMessage({ type: 'ready', engine: 'whisper' });
            } catch (err) {
                process.parentPort.postMessage({ type: 'error', message: err?.message || String(err) });
            }
            return;
        }

        if (msg.type === 'update_hotwords' && Array.isArray(msg.championNames) && msg.championNames.length) {
            // Keep champion list in memory only; never hot-swap Sherpa recognizer mid-stream (prevents native C++ crash & duplicate 70MB model)
            currentChampionNames = msg.championNames;
            return;
        }

        if (msg.type === 'stream_reset') {
            resetStreamingState();
            return;
        }

        if (msg.type === 'stream_audio' && (msg.audioBytes || msg.audio)) {
            try {
                const chunk = decodeAudioBytes(msg);
                if (sherpaVad && sherpaRecognizer) {
                    handleStreamChunk(chunk);
                }
            } catch (err) {
                console.error('[VoiceSTT] stream_audio error:', err?.message || err);
            }
            return;
        }

        if (msg.type === 'transcribe' && (msg.audioBytes || msg.audio)) {
            try {
                const mode = ['stop', 'wake', 'question', 'question_hq'].includes(msg.mode) ? msg.mode : 'question';
                const raw = decodeAudioBytes(msg);
                // Use Whisper + LoL French prompt for question/wake rescue accuracy; fall back to Sherpa only if Whisper fails
                try {
                    const normalized = normalizeSpeechAudio(raw);
                    if (!normalized) {
                        process.parentPort.postMessage({ type: 'transcript', id: msg.id, text: '' });
                        return;
                    }
                    let pipe = null;
                    if (mode === 'question_hq') {
                        pipe = await ensureSmallModel(msg.cacheDir).catch(() => ensureWhisperFallback(msg.cacheDir));
                    } else {
                        pipe = await ensureWhisperFallback(msg.cacheDir);
                    }
                    const maxTokens = mode === 'stop' ? 14 : (mode === 'wake' ? 20 : 52);
                    const text = await transcribeWithPrompt(pipe, normalized, maxTokens, mode);
                    process.parentPort.postMessage({ type: 'transcript', id: msg.id, text });
                    return;
                } catch (whisperErr) {
                    console.warn('[VoiceSTT] Whisper transcribe unavailable, falling back to Sherpa:', whisperErr?.message || whisperErr);
                }
                const sherpaReady = await ensureSherpaEngine(msg.cacheDir);
                if (sherpaReady?.recognizer) {
                    const text = transcribeWithSherpaOneShot(sherpaReady.recognizer, raw);
                    process.parentPort.postMessage({ type: 'transcript', id: msg.id, text });
                    return;
                }
                process.parentPort.postMessage({ type: 'transcript', id: msg.id, text: '' });
            } catch (err) {
                process.parentPort.postMessage({ type: 'transcript_error', id: msg.id, message: err?.message || String(err) });
            }
        }
    });
}

module.exports = {
    normalizeSpeechAudio,
    buildWhisperPromptConfig,
    transcribeWithPrompt,
    ensureSherpaEngine,
    transcribeWithSherpaOneShot,
    writeHotwordsFile
};
