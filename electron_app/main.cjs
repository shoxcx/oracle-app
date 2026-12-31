const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, Tray, Menu, nativeImage, utilityProcess } = require('electron');
if (!app.requestSingleInstanceLock()) {
    app.quit();
    process.exit(0);
}
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

process.on('uncaughtException', (err) => {
    if (err.code === 'EPIPE') {
        // Ignore broken pipe errors which can crash the app when console.log/warn writes to a closed stdout
        return;
    }
    console.error('Uncaught Exception:', err);
});

// Ignore stdout and stderr EPIPE errors
if (process.stdout && process.stdout.on) {
    process.stdout.on('error', (err) => {
        if (err.code !== 'EPIPE') console.error('stdout error:', err);
    });
}
if (process.stderr && process.stderr.on) {
    process.stderr.on('error', (err) => {
        if (err.code !== 'EPIPE') console.error('stderr error:', err);
    });
}

// Set AppUserModelId to ensure correct taskbar icon in Windows (even in dev)
app.setAppUserModelId("com.oracle.app");

// Allow automatic audio capture / playback without needing focus click on transparent overlays
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Allow self-signed certs for LCU
app.commandLine.appendSwitch('ignore-certificate-errors');
// Note: per-overlay windows already set backgroundThrottling: false individually, while mainWindow keeps backgroundThrottling: true so minimized/occluded UI consumes near-zero CPU
// Add local relative imports
const lcu = require('./lcu.cjs');
const liveApi = require('./live_api.cjs');
const scraper = require('./scraper.cjs');
const riotApi = require('./riot_api.cjs');
const { askLolAssistant, synthesizeFrenchSpeechWav, streamFrenchSpeechMp3, warmVoiceEngine, getVoiceChampionNames } = require('./voice_qa.cjs');

let tray = null;
let isAppQuitting = false;

let mainWindow;
let liveWindow;
let loadingWindow;
let draftWindow;
let toastWindow;
let voiceWindow; // New Voice Assistant Window
let musicWindow; // Music Overlay
let ingameWindow; // InGame Helper Overlay
const media = require('./media.cjs');
const net = require('net');

function isDevServerUp(port = 5174, timeoutMs = 250) {
    if (app.isPackaged) return Promise.resolve(false);
    const probeHost = (host) => new Promise((resolve) => {
        const socket = new net.Socket();
        let settled = false;
        const done = (ok) => {
            if (!settled) {
                settled = true;
                try { socket.destroy(); } catch (e) { }
                resolve(ok);
            }
        };
        socket.setTimeout(timeoutMs);
        socket.once('connect', () => done(true));
        socket.once('timeout', () => done(false));
        socket.once('error', () => done(false));
        socket.connect(port, host);
    });
    return Promise.all([probeHost('127.0.0.1'), probeHost('::1')]).then(res => res.some(Boolean));
}

async function loadAppWindow(win, mode = '') {
    if (!win || win.isDestroyed()) return;
    const distPath = path.join(__dirname, '../dist/index.html');
    const search = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    const loadDist = () => {
        if (!win || win.isDestroyed()) return;
        win.loadFile(distPath, mode ? { search } : {}).catch(err => console.error('[Main] loadFile failed:', err));
    };

    const devAlive = await isDevServerUp(5174, 150);
    if (devAlive) {
        let fellBack = false;
        win.webContents.once('did-fail-load', (_, code, desc) => {
            if (!fellBack && fs.existsSync(distPath)) {
                fellBack = true;
                console.warn(`[Main] Dev URL failed (${code}: ${desc}), falling back to dist/index.html`);
                loadDist();
            }
        });
        win.loadURL(`http://localhost:5174${search}`).catch(() => loadDist());
    } else if (fs.existsSync(distPath)) {
        loadDist();
    } else {
        win.loadURL(`http://localhost:5174${search}`).catch(() => { });
    }
}

async function fadeOutAndHide(win) {
    if (!win || win.isDestroyed()) return;
    for (let i = 1; i >= 0; i -= 0.1) {
        if (win.isDestroyed()) return;
        win.setOpacity(Math.max(0, i));
        await new Promise(r => setTimeout(r, 15));
    }
    if (!win.isDestroyed()) {
        win.hide();
        win.setOpacity(1);
    }
}

async function fadeOutAndMinimize(win) {
    if (!win || win.isDestroyed()) return;
    for (let i = 1; i >= 0; i -= 0.1) {
        if (win.isDestroyed()) return;
        win.setOpacity(Math.max(0, i));
        await new Promise(r => setTimeout(r, 15));
    }
    if (!win.isDestroyed()) {
        win.minimize();
        setTimeout(() => { if (!win.isDestroyed()) win.setOpacity(1); }, 500);
    }
}

function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1600,
        height: 1000,
        minWidth: 1000,
        minHeight: 700,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            webviewTag: true,
            backgroundThrottling: true
        },
        title: 'Oracle',
        icon: path.join(__dirname, 'icon.png'),
        backgroundColor: '#1C1C21',
        show: false,
        frame: false,
        autoHideMenuBar: true,
        resizable: false
    });

    loadAppWindow(mainWindow);
    mainWindow.once('ready-to-show', () => {
        mainWindow.setAlwaysOnTop(true);
        mainWindow.show();
        mainWindow.focus();
        setTimeout(() => {
            mainWindow.setAlwaysOnTop(false);
            // Workaround for Windows UIPI/Focus bug ignoring shortcuts for background processes
            const startupSettings = getSettings();
            currentRegisteredShortcut = null;
            currentLoadingShortcut = null;
            registerGlobalShortcuts(startupSettings.winrateShortcut || 'Alt+O', startupSettings.loadingShortcut || 'Alt+B');
        }, 300);
    });

    mainWindow.on('close', (event) => {
        if (!isAppQuitting) {
            event.preventDefault();

            let settings = {};
            let SETTINGS_PATH = '';
            try {
                const path = require('path');
                const fs = require('fs');
                SETTINGS_PATH = path.join(app.getPath('userData'), 'settings.json');
                if (fs.existsSync(SETTINGS_PATH)) settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
            } catch (e) { }

            const behavior = settings.closeBehavior || 'ask';

            if (behavior === 'close') {
                isAppQuitting = true;
                app.quit();
            } else if (behavior === 'minimize') {
                fadeOutAndHide(mainWindow);
            } else {
                mainWindow.webContents.send('show-quit-modal');
            }
        }
    });

    mainWindow.on('closed', () => {
        [voiceWindow, musicWindow, loadingWindow, ingameWindow, toastWindow].forEach(w => {
            try { if (w && !w.isDestroyed()) w.destroy(); } catch { }
        });
        mainWindow = null;
    });
}

function createToastWindow() {
    if (toastWindow) return;

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;

    toastWindow = new BrowserWindow({
        width: 350,
        height: 800, // Significantly taller for more toasts
        x: width - 360,
        y: Math.max(10, height - 850),
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            backgroundThrottling: false
        },
        title: 'Oracle Social',
        backgroundColor: '#00000000',
        show: false,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: true,
        focusable: false,
        hasShadow: false,
        type: 'toolbar' // Helps desktop placement
    });

    loadAppWindow(toastWindow, 'toast');
    toastWindow.setIgnoreMouseEvents(true, { forward: true });

    // Debug logging
    console.log('[Main] Toast window loading: mode=toast');
    toastWindow.webContents.on('did-fail-load', (e, errorCode, errorDescription) => {
        console.error(`[Main] Toast window failed to load: ${errorDescription} (${errorCode})`);
    });

    toastWindow.on('closed', () => {
        console.log("[Main] Toast window closed");
        toastWindow = null;
        toastWindowReady = false;
    });

    // Uncomment to debug the toast window directly
    // toastWindow.webContents.openDevTools({ mode: 'detach' });
}

function createLiveWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.bounds;
    liveWindow = new BrowserWindow({
        width: width,
        height: height,
        x: 0,
        y: 0,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            backgroundThrottling: false
        },
        title: 'Oracle Live Game',
        backgroundColor: '#00000000',
        thickFrame: false,
        show: false,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        hasShadow: false
    });

    loadAppWindow(liveWindow, 'live');
}

function createLoadingWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    loadingWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        x: Math.round(primaryDisplay.bounds.x + (primaryDisplay.bounds.width - 1400) / 2),
        y: Math.round(primaryDisplay.bounds.y + (primaryDisplay.bounds.height - 900) / 2),
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            backgroundThrottling: false
        },
        title: 'Oracle Loading Screen',
        backgroundColor: '#00000000',
        thickFrame: false,
        show: false,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: true,
        hasShadow: false
    });

    // loadingWindow.setIgnoreMouseEvents(true, { forward: true });

    loadingWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    loadingWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    loadingWindow.on('page-title-updated', (e) => e.preventDefault());

    loadAppWindow(loadingWindow, 'loading');
}

function createDraftWindow() {
    draftWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            backgroundThrottling: false
        },
        title: 'Oracle Draft Sim',
        backgroundColor: '#00000000',
        thickFrame: false,
        show: false,
        frame: false,
        transparent: true,
        autoHideMenuBar: true,
        resizable: false
    });

    loadAppWindow(draftWindow, 'draft');
}

function createVoiceWindow() {
    if (voiceWindow && !voiceWindow.isDestroyed()) return;
    const settings = getSettings();
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;
    const winW = 370;
    const winH = 260;

    let defaultX = Math.max(10, width - winW - 14);
    let defaultY = 12;
    if (settings.voiceWindowPos) {
        defaultX = Math.max(0, Math.min(width - winW, Number(settings.voiceWindowPos.x) ?? defaultX));
        defaultY = Math.max(0, Math.min(height - winH, Number(settings.voiceWindowPos.y) ?? defaultY));
    }

    voiceWindow = new BrowserWindow({
        width: winW,
        height: winH,
        x: defaultX,
        y: defaultY,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            backgroundThrottling: false
        },
        title: 'Oracle Voice',
        backgroundColor: '#00000000',
        show: false,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        focusable: false,
        hasShadow: false,
        type: 'toolbar'
    });

    voiceWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    voiceWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    voiceWindow.once('ready-to-show', () => {
        if (voiceWindow && !voiceWindow.isDestroyed()) {
            voiceWindow.showInactive();
            voiceWindow.setAlwaysOnTop(true, 'screen-saver', 1);
        }
    });
    voiceWindow.on('closed', () => { voiceWindow = null; });

    loadAppWindow(voiceWindow, 'voice');
    voiceWindow.setIgnoreMouseEvents(true, { forward: true });
}

ipcMain.handle('window:toggle-voice', (_e, enable) => {
    try {
        const s = getSettings() || {};
        s.voiceAssistantEnabled = Boolean(enable);
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2));
        currentSettings = { ...currentSettings, voiceAssistantEnabled: Boolean(enable) };
    } catch (err) { }

    if (enable) {
        if (!voiceWindow || voiceWindow.isDestroyed()) createVoiceWindow();
        else {
            voiceWindow.showInactive();
            voiceWindow.setAlwaysOnTop(true, 'screen-saver', 1);
        }
    } else if (voiceWindow && !voiceWindow.isDestroyed()) {
        voiceWindow.destroy();
        voiceWindow = null;
    }
    if (!enable) {
        stopVoiceSttWorker();
    }
    return true;
});

let voiceSttProcess = null;
let voiceSttReady = false;
let voiceSttEngine = null;
let voiceSttError = null;
let voiceSttRestartCount = 0;
let voiceSttRestartTimer = null;
const pendingSttJobs = new Map();

function stopVoiceSttWorker() {
    if (voiceSttRestartTimer) {
        clearTimeout(voiceSttRestartTimer);
        voiceSttRestartTimer = null;
    }
    voiceSttRestartCount = 0;
    if (voiceSttProcess) {
        const procToKill = voiceSttProcess;
        voiceSttProcess = null;
        try { procToKill.kill(); } catch { }
    }
    voiceSttReady = false;
    voiceSttEngine = null;
    for (const [, pending] of pendingSttJobs) {
        try { clearTimeout(pending.timer); } catch { }
        try { pending.resolve({ ok: false, error: 'STT worker stopped' }); } catch { }
    }
    pendingSttJobs.clear();
}

function ensureVoiceSttWorker() {
    if (voiceSttProcess) return voiceSttProcess;
    const workerPath = path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'voice_stt_worker.cjs');
    const cacheDir = path.join(app.getPath('userData'), 'whisper-models');
    voiceSttReady = false;
    voiceSttEngine = null;
    voiceSttError = null;

    const proc = utilityProcess.fork(workerPath);
    voiceSttProcess = proc;

    proc.on('message', (msg) => {
        if (!msg) return;
        if (msg.type === 'ready') {
            voiceSttReady = true;
            voiceSttEngine = msg.engine || 'whisper';
            voiceSttError = null;
            voiceSttRestartCount = 0;
            if (voiceWindow && !voiceWindow.isDestroyed()) {
                try { voiceWindow.webContents.send('voice:stt-ready', { engine: voiceSttEngine }); } catch { }
            }
            return;
        }
        if (msg.type === 'error') {
            voiceSttError = msg.message || 'STT init error';
            if (voiceWindow && !voiceWindow.isDestroyed()) {
                try { voiceWindow.webContents.send('voice:stt-error', voiceSttError); } catch { }
            }
            return;
        }
        if (msg.type === 'vad' || msg.type === 'partial' || msg.type === 'final') {
            if (voiceWindow && !voiceWindow.isDestroyed()) {
                try { voiceWindow.webContents.send('voice:stt-stream-event', msg); } catch { }
            }
            return;
        }
        if ((msg.type === 'transcript' || msg.type === 'transcript_error') && msg.id != null) {
            const pending = pendingSttJobs.get(msg.id);
            if (pending) {
                pendingSttJobs.delete(msg.id);
                clearTimeout(pending.timer);
                if (msg.type === 'transcript') {
                    pending.resolve({ ok: true, id: msg.id, text: msg.text || '' });
                } else {
                    pending.resolve({ ok: false, id: msg.id, error: msg.message || 'Transcription failed' });
                }
            }
        }
    });

    proc.on('exit', (code) => {
        const wasActive = voiceSttProcess === proc;
        if (wasActive) {
            voiceSttProcess = null;
            voiceSttReady = false;
            voiceSttEngine = null;
        }
        for (const [, pending] of pendingSttJobs) {
            clearTimeout(pending.timer);
            pending.resolve({ ok: false, error: 'STT process exited' });
        }
        pendingSttJobs.clear();

        if (wasActive && !isAppQuitting && voiceWindow && !voiceWindow.isDestroyed()) {
            console.warn(`[VoiceSTT] Worker exited unexpectedly (code=${code}); restart attempt ${voiceSttRestartCount + 1}/3`);
            if (voiceSttRestartCount < 3) {
                voiceSttRestartCount += 1;
                if (voiceSttRestartTimer) clearTimeout(voiceSttRestartTimer);
                voiceSttRestartTimer = setTimeout(() => {
                    voiceSttRestartTimer = null;
                    if (!isAppQuitting && voiceWindow && !voiceWindow.isDestroyed() && !voiceSttProcess) {
                        ensureVoiceSttWorker();
                    }
                }, 1500);
            } else {
                voiceSttError = `STT worker crashed (${code})`;
                try { voiceWindow.webContents.send('voice:stt-error', voiceSttError); } catch { }
            }
        }
    });

    proc.postMessage({ type: 'init', cacheDir });
    return proc;
}

ipcMain.handle('voice:stt-init', async () => {
    try {
        ensureVoiceSttWorker();
        warmVoiceEngine(scraper, getSettings()).catch(() => { });
        return { ok: true, ready: voiceSttReady, engine: voiceSttEngine, error: voiceSttError };
    } catch (e) {
        return { ok: false, ready: false, error: e?.message || 'Native STT unavailable' };
    }
});

ipcMain.on('voice:stt-stream-chunk', (_e, payload) => {
    try {
        if (!voiceSttProcess || !voiceSttReady || voiceSttEngine !== 'sherpa') return;
        const audioBytes = payload?.audioBytes;
        if (!audioBytes) return;
        const u8 = Buffer.isBuffer(audioBytes)
            ? audioBytes
            : (audioBytes instanceof Uint8Array
                ? Buffer.from(audioBytes.buffer, audioBytes.byteOffset, audioBytes.byteLength)
                : Buffer.from(audioBytes));
        voiceSttProcess.postMessage({ type: 'stream_audio', audioBytes: u8 });
    } catch (err) {
        console.warn('[VoiceSTT] stream chunk relay failed:', err?.message || err);
    }
});

ipcMain.on('voice:stt-stream-reset', () => {
    try {
        if (voiceSttProcess) voiceSttProcess.postMessage({ type: 'stream_reset' });
    } catch { }
});

ipcMain.handle('voice:stt-transcribe', async (_e, payload) => {
    try {
        const proc = ensureVoiceSttWorker();
        const id = payload?.id;
        const audioBytes = payload?.audioBytes || payload?.audio;
        if (!audioBytes) return { ok: false, id, error: 'Empty audio' };
        const cacheDir = path.join(app.getPath('userData'), 'whisper-models');
        const u8 = Buffer.isBuffer(audioBytes)
            ? audioBytes
            : (audioBytes instanceof Uint8Array
                ? Buffer.from(audioBytes.buffer, audioBytes.byteOffset, audioBytes.byteLength)
                : (audioBytes instanceof Float32Array
                    ? Buffer.from(audioBytes.buffer, audioBytes.byteOffset, audioBytes.byteLength)
                    : Buffer.from(audioBytes)));
        return await new Promise((resolve) => {
            const timer = setTimeout(() => {
                pendingSttJobs.delete(id);
                resolve({ ok: false, id, error: 'STT timeout' });
            }, 25000);
            pendingSttJobs.set(id, { resolve, timer });
            proc.postMessage({ type: 'transcribe', id, audioBytes: u8, cacheDir, mode: payload?.mode || 'question' });
        });
    } catch (e) {
        return { ok: false, id: payload?.id, error: e?.message || 'STT invoke error' };
    }
});

ipcMain.handle('voice:ask-lol', async (_e, question) => {
    const s = getSettings();
    warmVoiceEngine(scraper, s).catch(() => { });
    return await askLolAssistant({ question, scraper, liveApi, settings: s });
});

ipcMain.handle('voice:synthesize-tts', async (_e, text) => {
    return await synthesizeFrenchSpeechWav(text, getSettings());
});

let activeTtsStreamSeq = 0;
ipcMain.on('voice:tts-stream-cancel', () => {
    activeTtsStreamSeq += 1;
});

ipcMain.on('voice:tts-stream-start', async (event, payload) => {
    const streamId = payload?.streamId;
    const text = payload?.text || '';
    const mySeq = ++activeTtsStreamSeq;
    const isCancelled = () => mySeq !== activeTtsStreamSeq || event.sender.isDestroyed();
    const safeSend = (ch, data) => {
        try { if (!event.sender.isDestroyed()) event.sender.send(ch, data); } catch { }
    };
    try {
        const res = await streamFrenchSpeechMp3(text, getSettings(), {
            isCancelled,
            onChunk: (u8) => {
                if (!isCancelled()) safeSend('voice:tts-stream-chunk', { streamId, chunk: u8 });
            }
        });
        if (!isCancelled()) {
            if (res?.ok) safeSend('voice:tts-stream-end', { streamId });
            else safeSend('voice:tts-stream-error', { streamId, error: res?.error || 'Stream empty' });
        }
    } catch (err) {
        if (!isCancelled()) {
            safeSend('voice:tts-stream-error', { streamId, error: err?.message || String(err) });
        }
    }
});

ipcMain.handle('voice:warm-tts', async () => {
    warmVoiceEngine(scraper, getSettings()).catch(() => { });
    return { ok: true };
});

function broadcastVoiceSettings(s) {
    warmVoiceEngine(scraper, s || getSettings()).catch(() => { });
    if (voiceWindow && !voiceWindow.isDestroyed()) {
        try {
            voiceWindow.webContents.send('voice:settings-updated', {
                voiceInputDeviceId: s?.voiceInputDeviceId || '',
                voiceOutputDeviceId: s?.voiceOutputDeviceId || '',
                voiceSensitivity: s?.voiceSensitivity
            });
        } catch (e) { }
    }
}

let toastWindowReady = false;
let pendingToasts = [];

ipcMain.on('social:toast-ready', () => {
    console.log("[Main] Toast window marked as READY");
    toastWindowReady = true;
    if (toastWindow && !toastWindow.isDestroyed()) {
        pendingToasts.forEach(data => {
            toastWindow.showInactive();
            toastWindow.setFocusable(false);
            toastWindow.setAlwaysOnTop(true, 'screen-saver');
            toastWindow.webContents.send('social:new-toast', data);
        });
        pendingToasts = [];
    }
});

ipcMain.handle('window:hide-toast', () => {
    if (toastWindow && !toastWindow.isDestroyed()) {
        fadeOutAndHide(toastWindow);
    }
});

ipcMain.handle('social:trigger-toast', (event, data) => {
    console.log("[Main] social:trigger-toast called with:", data);

    if (!toastWindow || toastWindow.isDestroyed()) {
        console.log("[Main] Creating toast window...");
        createToastWindow();
    }

    if (!toastWindowReady) {
        console.log("[Main] Queuing toast...");
        pendingToasts.push(data);
    } else {
        toastWindow.showInactive();
        toastWindow.setFocusable(false);
        toastWindow.setAlwaysOnTop(true, 'screen-saver');
        toastWindow.webContents.send('social:new-toast', data);
    }
});

ipcMain.handle('window:minimize', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) fadeOutAndMinimize(win);
});

ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.close();
    }
});

ipcMain.handle('window:set-fullscreen', (event, full) => {
    const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    if (win && !win.isDestroyed()) {
        win.setFullScreen(full);
    }
});

ipcMain.handle('window:show', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.show();
});

ipcMain.handle('window:hide', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) {
        if (win === loadingWindow) win.userHidden = true;
        fadeOutAndHide(win);
    }
});

function createMusicWindow() {
    if (musicWindow) return;
    const settings = getSettings();
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;

    let defaultX = 20;
    let defaultY = Math.max(20, height - 190);
    if (settings.musicWindowPos) {
        defaultX = Math.max(0, Math.min(width - 360, Number(settings.musicWindowPos.x) || 20));
        defaultY = Math.max(0, Math.min(height - 170, Number(settings.musicWindowPos.y) || defaultY));
    }

    musicWindow = new BrowserWindow({
        width: 360,
        height: 170,
        x: defaultX,
        y: defaultY,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            backgroundThrottling: false
        },
        title: 'Oracle Music',
        backgroundColor: '#00000000',
        thickFrame: false,
        show: false,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        focusable: false,
        hasShadow: false,
        type: 'toolbar'
    });

    // By default, the music window is click-through (so it doesn't swallow clicks in game)
    // The React app will turn it to false ONLY when hovering!
    musicWindow.setIgnoreMouseEvents(true, { forward: true });

    loadAppWindow(musicWindow, 'music');
    musicWindow.setAlwaysOnTop(true, 'screen-saver');

    musicWindow.on('moved', () => {
        if (!musicWindow) return;
        const [x, y] = musicWindow.getPosition();
        let curSettings = getSettings();
        curSettings.musicWindowPos = { x, y };
        const path = require('path');
        const fs = require('fs');
        const SETTINGS_PATH = path.join(app.getPath('userData'), 'settings.json');
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(curSettings, null, 2));
    });

    musicWindow.on('closed', () => {
        musicWindow = null;
    });
}

ipcMain.handle('window:toggle-music', (e, enable) => {
    if (enable) {
        if (!musicWindow) createMusicWindow();
        musicWindow.showInactive();
    } else {
        if (musicWindow) {
            fadeOutAndHide(musicWindow).then(() => {
                if (musicWindow && !musicWindow.isDestroyed()) musicWindow.close();
            });
        }
    }
});

ipcMain.handle('window:reset-overlay-positions', () => {
    try {
        const s = getSettings() || {};
        delete s.musicWindowPos;
        delete s.voiceWindowPos;
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2));
        currentSettings = { ...currentSettings };
        delete currentSettings.musicWindowPos;
        delete currentSettings.voiceWindowPos;
    } catch (e) { }

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;
    if (musicWindow && !musicWindow.isDestroyed()) {
        musicWindow.setPosition(20, Math.max(20, height - 190));
    }
    if (voiceWindow && !voiceWindow.isDestroyed()) {
        voiceWindow.setPosition(Math.max(10, width - 370 - 14), 12);
    }
    if (loadingWindow && !loadingWindow.isDestroyed()) {
        const lb = loadingWindow.getBounds();
        loadingWindow.setBounds({
            x: Math.round(primaryDisplay.bounds.x + (primaryDisplay.bounds.width - lb.width) / 2),
            y: Math.round(primaryDisplay.bounds.y + (primaryDisplay.bounds.height - lb.height) / 2),
            width: lb.width,
            height: lb.height
        });
    }
    BrowserWindow.getAllWindows().forEach(w => {
        if (!w.isDestroyed()) w.webContents.send('overlay:reset-positions');
    });
    return true;
});

function createInGameWindow() {
    if (ingameWindow) return;
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.bounds;
    ingameWindow = new BrowserWindow({
        width: width,
        height: height,
        x: 0,
        y: 0,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false,
            backgroundThrottling: false
        },
        title: 'Oracle InGame',
        backgroundColor: '#00000000',
        show: false,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: true,
        focusable: false,
        hasShadow: false,
        type: 'toolbar'
    });

    ingameWindow.setIgnoreMouseEvents(true, { forward: true });

    loadAppWindow(ingameWindow, 'ingame');
    ingameWindow.setAlwaysOnTop(true, 'screen-saver');

    ingameWindow.on('closed', () => {
        ingameWindow = null;
    });
}

ipcMain.handle('window:toggle-ingame', (e, enable, data) => {
    if (enable) {
        if (!ingameWindow) createInGameWindow();
        ingameWindow.showInactive();
        if (data) ingameWindow.webContents.send('ingame:update', data);
    } else if (ingameWindow && !ingameWindow.isDestroyed()) {
        fadeOutAndHide(ingameWindow);
    }
});



// lazy handlers moved to the bottom of the file

const dragLockedWinIds = new Set();
const overlayHitRects = new Map();
const lastIgnoreStateByWinId = new Map();
let activeWindowDrag = null; // { win, saveKey, interval }
let activeWidgetDrag = null; // { win, id, interval }

function applyWindowIgnoreMouse(win, ignore, options) {
    if (!win || win.isDestroyed()) return;
    if (ignore && dragLockedWinIds.has(win.id)) return;
    const nextState = Boolean(ignore);
    lastIgnoreStateByWinId.set(win.id, nextState);
    if (nextState) {
        win.setIgnoreMouseEvents(true, options || { forward: true });
    } else {
        win.setIgnoreMouseEvents(false);
    }
}

function stopActiveWindowDrag(savePos = true) {
    if (!activeWindowDrag) return;
    const { win, saveKey, interval } = activeWindowDrag;
    activeWindowDrag = null;
    if (interval) clearInterval(interval);
    if (win && !win.isDestroyed()) {
        dragLockedWinIds.delete(win.id);
        if (savePos && saveKey) {
            try {
                const [x, y] = win.getPosition();
                const s = getSettings() || {};
                s[saveKey] = { x, y };
                fs.writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2));
                currentSettings = s;
            } catch (e) { }
        }
        try { win.webContents.send('overlay:force-end-drag'); } catch (e) { }
    }
}

function startWindowDrag(win, saveKey = null) {
    if (!win || win.isDestroyed()) return;
    stopActiveWindowDrag(false);
    dragLockedWinIds.add(win.id);
    applyWindowIgnoreMouse(win, false);
    const startCursor = screen.getCursorScreenPoint();
    const bounds = win.getBounds();
    const startX = bounds.x;
    const startY = bounds.y;
    const interval = setInterval(() => {
        if (!win || win.isDestroyed()) {
            stopActiveWindowDrag(false);
            return;
        }
        const cur = screen.getCursorScreenPoint();
        const disp = screen.getDisplayNearestPoint(cur);
        const area = disp?.workArea || { x: 0, y: 0, width: 1920, height: 1080 };
        const nextX = Math.max(area.x, Math.min(area.x + area.width - bounds.width, Math.round(startX + (cur.x - startCursor.x))));
        const nextY = Math.max(area.y, Math.min(area.y + area.height - bounds.height, Math.round(startY + (cur.y - startCursor.y))));
        win.setPosition(nextX, nextY);
    }, 16);
    activeWindowDrag = { win, saveKey, interval };
}

function stopMusicMainDrag(savePos = true) {
    stopActiveWindowDrag(savePos);
}

function stopWidgetMainDrag() {
    if (!activeWidgetDrag) return;
    const { win, interval } = activeWidgetDrag;
    activeWidgetDrag = null;
    if (interval) clearInterval(interval);
    if (win && !win.isDestroyed()) {
        dragLockedWinIds.delete(win.id);
        try { win.webContents.send('overlay:force-end-drag'); } catch (e) { }
    }
}

ipcMain.on('overlay:set-hit-rects', (event, rects) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    const clean = Array.isArray(rects)
        ? rects
            .filter(r => r && Number.isFinite(r.left) && Number.isFinite(r.top) && Number.isFinite(r.right) && Number.isFinite(r.bottom))
            .map(r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }))
        : [];
    overlayHitRects.set(win.id, clean);
});

ipcMain.on('overlay:widget-drag-start', (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed() || !payload || !payload.id) return;
    stopWidgetMainDrag();
    dragLockedWinIds.add(win.id);
    applyWindowIgnoreMouse(win, false);
    const startCursor = screen.getCursorScreenPoint();
    const startX = Number(payload.startX) || 0;
    const startY = Number(payload.startY) || 0;
    const bounds = win.getBounds();
    const interval = setInterval(() => {
        if (!win || win.isDestroyed()) {
            stopWidgetMainDrag();
            return;
        }
        const cur = screen.getCursorScreenPoint();
        const nextX = Math.max(0, Math.min(Math.max(0, bounds.width - 60), Math.round(startX + (cur.x - startCursor.x))));
        const nextY = Math.max(0, Math.min(Math.max(0, bounds.height - 40), Math.round(startY + (cur.y - startCursor.y))));
        try {
            win.webContents.send('overlay:widget-drag-pos', { id: payload.id, x: nextX, y: nextY });
        } catch (e) { }
    }, 16);
    activeWidgetDrag = { win, id: payload.id, interval };
});

ipcMain.on('overlay:widget-drag-end', () => {
    if (activeWidgetDrag?.interval) {
        clearInterval(activeWidgetDrag.interval);
    }
    if (activeWidgetDrag?.win && !activeWidgetDrag.win.isDestroyed()) {
        dragLockedWinIds.delete(activeWidgetDrag.win.id);
    }
    activeWidgetDrag = null;
});

ipcMain.on('overlay:drag-lock', (event, locked) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    if (locked) {
        dragLockedWinIds.add(win.id);
        applyWindowIgnoreMouse(win, false);
    } else {
        dragLockedWinIds.delete(win.id);
    }
});

ipcMain.on('music:drag-start', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    startWindowDrag(win, 'musicWindowPos');
});

ipcMain.on('music:drag-end', () => {
    stopActiveWindowDrag(true);
});

ipcMain.on('voice:drag-start', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    startWindowDrag(win, 'voiceWindowPos');
});

ipcMain.on('voice:drag-end', () => {
    stopActiveWindowDrag(true);
});

let overlayHitTestInterval = null;
let lastHitTestCursorKey = '';
const overlayBoundsCache = new Map();
function getCachedOverlayBounds(win) {
    let b = overlayBoundsCache.get(win.id);
    if (!b) {
        b = win.getBounds();
        overlayBoundsCache.set(win.id, b);
        const refresh = () => {
            if (!win.isDestroyed()) overlayBoundsCache.set(win.id, win.getBounds());
        };
        win.on('moved', refresh);
        win.on('resized', refresh);
        win.once('closed', () => overlayBoundsCache.delete(win.id));
    }
    return b;
}
function startOverlayHitTestLoop() {
    if (overlayHitTestInterval) return;
    overlayHitTestInterval = setInterval(() => {
        const candidates = [
            { win: musicWindow, pad: 4, useWholeBounds: true },
            { win: voiceWindow, pad: 8, useWholeBounds: false },
            { win: ingameWindow, pad: 8, useWholeBounds: false }
        ].filter(c => c.win && !c.win.isDestroyed() && c.win.isVisible());
        if (candidates.length === 0) {
            lastHitTestCursorKey = '';
            return;
        }
        const pt = screen.getCursorScreenPoint();
        const cursorKey = `${pt.x},${pt.y},${candidates.length},${dragLockedWinIds.size}`;
        if (cursorKey === lastHitTestCursorKey) return;
        lastHitTestCursorKey = cursorKey;

        for (const { win, pad, useWholeBounds } of candidates) {
            if (dragLockedWinIds.has(win.id)) {
                if (lastIgnoreStateByWinId.get(win.id) !== false) applyWindowIgnoreMouse(win, false);
                continue;
            }
            const b = getCachedOverlayBounds(win);
            const lx = pt.x - b.x;
            const ly = pt.y - b.y;
            const inWindow = lx >= 0 && ly >= 0 && lx <= b.width && ly <= b.height;
            let isOverInteractive = false;
            if (inWindow) {
                if (useWholeBounds) {
                    isOverInteractive = lx >= pad && ly >= pad && lx <= (b.width - pad) && ly <= (b.height - pad);
                } else {
                    const rects = overlayHitRects.get(win.id) || [];
                    isOverInteractive = rects.some(r =>
                        lx >= (r.left - pad) && lx <= (r.right + pad) &&
                        ly >= (r.top - pad) && ly <= (r.bottom + pad)
                    );
                }
            }
            const nextIgnore = !isOverInteractive;
            if (lastIgnoreStateByWinId.get(win.id) !== nextIgnore) {
                applyWindowIgnoreMouse(win, nextIgnore, { forward: true });
            }
        }
    }, 180);
}

ipcMain.handle('window:set-ignore-mouse-events', (event, ignore, options) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
        applyWindowIgnoreMouse(win, ignore, options);
    }
});

ipcMain.on('window:set-ignore-mouse-events-sync', (event, ignore, options) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
        applyWindowIgnoreMouse(win, ignore, options);
    }
});

ipcMain.on('window:move-to', (event, coords) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed() && coords && typeof coords.x === 'number' && typeof coords.y === 'number') {
        const display = screen.getPrimaryDisplay();
        const { width, height } = display.workAreaSize;
        const bounds = win.getBounds();
        const clampedX = Math.max(0, Math.min(width - bounds.width, Math.round(coords.x)));
        const clampedY = Math.max(0, Math.min(height - bounds.height, Math.round(coords.y)));
        win.setPosition(clampedX, clampedY);
    }
});


ipcMain.handle('lcu:get-summoner-by-name', async (_, name) => lcu.getSummonerByName(name));
ipcMain.handle('lcu:get-summoner-by-puuid', async (_, puuid) => lcu.getSummonerByPuuid(puuid));

ipcMain.handle('scraper:log', (_, msg) => console.log(msg));

// Fast profile icon fetcher using LCU first, then DeepLoL/OP.GG HTTP
ipcMain.handle('scraper:fast-icon-fetch', async (_, name, region) => {
    console.log(`[FastIcon] Request received for: ${name} (Region: ${region})`);
    try {
        const lcuUser = await lcu.getSummonerByName(name).catch(() => null);
        if (lcuUser && lcuUser.profileIconId) {
            return lcuUser.profileIconId;
        }
        const resolved = await scraper.resolveDeepSummoner(name, region || 'EUW').catch(() => null);
        if (resolved && resolved.iconId) {
            return resolved.iconId;
        }
    } catch (e) {
        console.error('[FastIcon] Failed:', e.message);
    }
    return 29;
});

ipcMain.handle('scraper:autocomplete-summoners', async (_, query, region) => {
    try {
        const list = await scraper.autocompleteSummoners(query, region || 'EUW');
        if (Array.isArray(list) && list.length > 0) return list;
        const q = String(query || '').trim();
        if (q.includes('#')) {
            const lcuUser = await lcu.getSummonerByName(q).catch(() => null);
            if (lcuUser && (lcuUser.gameName || lcuUser.displayName)) {
                const gName = lcuUser.gameName || lcuUser.displayName;
                const tLine = lcuUser.tagLine || (region || 'EUW');
                return [{
                    name: gName,
                    tag: tLine,
                    fullName: `${gName}#${tLine}`,
                    region: String(region || 'EUW').toUpperCase(),
                    iconId: lcuUser.profileIconId || 29,
                    tier: 'UNRANKED',
                    division: '',
                    level: lcuUser.summonerLevel || 0
                }];
            }
        }
        return [];
    } catch (e) {
        return [];
    }
});

ipcMain.handle('lcu:search-summoner', async (_, name, region, skipLcu, puuid, skipScraper) => {
    let effectiveRegion = region;
    if (puuid && String(puuid).startsWith('ext~')) {
        const parsedExt = scraper.parseExtPuuid(puuid, region);
        if (parsedExt.region) effectiveRegion = parsedExt.region;
    }
    console.log(`[IPC] search-summoner: name=${name}, region=${effectiveRegion}, skip=${skipLcu}, puuid=${puuid}, skipScraper=${skipScraper}`);
    if (!skipLcu) {
        if (puuid && !String(puuid).startsWith('ext~')) {
            let user = await lcu.getSummonerByPuuid(puuid);
            if (user && user.puuid) return { ...user, region: effectiveRegion || 'EUW' };
        }
        if (name) {
            let user = await Promise.race([
                lcu.getSummonerByName(name).catch(() => null),
                new Promise(r => setTimeout(() => r(null), 700))
            ]);
            if (user && user.puuid) {
                if (!user.summonerLevel && user.puuid) {
                    const full = await lcu.getSummonerByPuuid(user.puuid).catch(() => null);
                    if (full && full.puuid) user = { ...user, ...full };
                }
                console.log(`[IPC] Found via LCU: ${user.displayName}`);
                return { ...user, region: effectiveRegion || 'EUW' };
            }
        }
    }

    // RIOT API PRIORITY if key exists
    if (riotApi.apiKey && name && name.includes('#')) {
        const [gameName, tagLine] = name.split('#');
        const account = await riotApi.getAccountByRiotId(gameName, tagLine, effectiveRegion);
        if (account && account.puuid) {
            const summoner = await riotApi.getSummonerByPuuid(account.puuid, effectiveRegion);
            if (summoner) {
                return {
                    ...summoner,
                    summonerId: summoner.id,
                    gameName: account.gameName,
                    tagLine: account.tagLine,
                    displayName: `${account.gameName}#${account.tagLine}`,
                    region: effectiveRegion
                };
            }
        }
    }

    if (!name) return null;
    if (name.startsWith('Bot ') || name.toLowerCase().includes('bot ')) {
        console.log(`[IPC] Skipping Scraper for Bot: ${name}`);
        return { displayName: name, isBot: true, profileIconId: 29, summonerLevel: 1, region: effectiveRegion };
    }

    if (skipScraper) {
        console.log(`[IPC] Skipping Scraper fallback for ${name} intentionally.`);
        return null;
    }

    console.log(`[IPC] Falling back to Scraper for ${name} [${effectiveRegion}]`);
    return scraper.searchSummoner(puuid && String(puuid).startsWith('ext~') ? puuid : name, effectiveRegion);
});

let manualUser = null;

ipcMain.handle('manual-login', async (_, { name, tag, region }) => {
    console.log(`[IPC] manual-login: ${name}#${tag} [${region}]`);
    try {
        const query = `${name}#${tag}`;
        const user = await scraper.searchSummoner(query, region);
        if (user) {
            manualUser = { ...user, isManual: true, region };
            console.log("[IPC] Manual login successful:", manualUser.displayName);
            return manualUser;
        }
    } catch (e) {
        console.error("Manual login failed", e);
    }
    return null;
});

ipcMain.handle('lcu:connect', async () => {
    if (manualUser) return true;
    const isRunning = await lcu.connect();
    return !!isRunning;
});

ipcMain.handle('lcu:get-current-summoner', async () => {
    if (manualUser) return manualUser;
    return lcu.getCurrentSummoner();
});

ipcMain.handle('scraper:get-meta', async (_, role) => scraper.getChampionMeta(role));
ipcMain.handle('scraper:get-tierlist', async (_, role, region, tier) => scraper.getTierlist(role, region, tier));
ipcMain.handle('scraper:get-clear-times', async () => scraper.getJungleClearTimes());
ipcMain.handle('scraper:get-latest-patch', async () => scraper.getLatestPatch());
ipcMain.handle('scraper:get-global-ladder', async (_, region) => scraper.getGlobalLadder(region));
ipcMain.handle('scraper:get-champion-build', async (_, name, role, region, tier) => scraper.getChampionBuild(name, role, region, tier));
ipcMain.handle('scraper:get-patch-notes', async () => scraper.getPatchNotes());
ipcMain.handle('scraper:get-esports-schedule', async () => scraper.getEsportsSchedule());
ipcMain.handle('scraper:get-esports-news', async () => scraper.getEsportsNews());
ipcMain.handle('scraper:get-esports-rankings', async () => scraper.getEsportsRankings());
ipcMain.handle('scraper:get-esports-team-profile', async (_, teamInfo) => scraper.getEsportsTeamProfile(teamInfo));
ipcMain.handle('scraper:get-international-events', async () => scraper.getInternationalEvents());
ipcMain.handle('scraper:get-top-live-streams', async () => scraper.getTopLiveStreams());
ipcMain.handle('scraper:get-matchup', async (_, champ1, champ2, role) => scraper.getMatchupAnalysis(champ1, champ2, role));
ipcMain.handle('scraper:get-rank-history', async (_, puuid, region, queueType) => scraper.getRankHistory(puuid, region, queueType));
ipcMain.handle('scraper:get-lp-history', async (_, name, region, queueType) => scraper.getRankedLPHistory(name, region, queueType));
const LP_TRACKER_PATH = path.join(app.getPath('userData'), 'lp_tracker_v1.json');
let lpTrackerCache = null;

function loadLpTracker() {
    if (lpTrackerCache) return lpTrackerCache;
    try {
        if (fs.existsSync(LP_TRACKER_PATH)) {
            lpTrackerCache = JSON.parse(fs.readFileSync(LP_TRACKER_PATH, 'utf8'));
            return lpTrackerCache;
        }
    } catch { }
    lpTrackerCache = { snapshots: {}, entries: [] };
    return lpTrackerCache;
}

function saveLpTracker() {
    if (!lpTrackerCache) return;
    fs.promises.writeFile(LP_TRACKER_PATH, JSON.stringify(lpTrackerCache)).catch(() => { });
}

async function trackRankedLpChange(puuid, stats) {
    if (!puuid || !stats?.queueMap) return;
    const db = loadLpTracker();
    if (!db.snapshots[puuid]) db.snapshots[puuid] = {};
    const snap = db.snapshots[puuid];

    for (const [qKey, qId, modeName] of [
        ['RANKED_SOLO_5x5', 420, 'ranked_solo_5x5'],
        ['RANKED_FLEX_SR', 440, 'ranked_flex_sr']
    ]) {
        const q = stats.queueMap[qKey];
        if (!q || !q.tier || q.tier === 'UNRANKED') continue;
        const currAbs = scraper.tierToAbsLp(q.tier, q.division || q.rank || '', q.leaguePoints || 0);
        const currTotal = (q.wins || 0) + (q.losses || 0);
        if (currAbs === null) continue;

        const prev = snap[qKey];
        if (prev && currTotal === prev.total + 1 && prev.absLp !== null) {
            const delta = currAbs - prev.absLp;
            if (delta >= -65 && delta <= 65) {
                try {
                    const recent = await lcu.getMatchHistory(puuid, 0, 5).catch(() => null);
                    const gList = recent?.games?.games || (Array.isArray(recent) ? recent : []);
                    const latestQ = gList.find(g => g.queueId === qId && (g.gameDuration > 10000 ? g.gameDuration / 1000 : g.gameDuration) >= 300);
                    if (latestQ?.gameId && !db.entries.some(e => String(e.gameId) === String(latestQ.gameId))) {
                        const selfPart = latestQ.participants?.[0];
                        db.entries.unshift({
                            puuid,
                            gameId: latestQ.gameId,
                            gameCreation: latestQ.gameCreation || Date.now(),
                            lpDelta: delta,
                            lpStr: `${delta >= 0 ? '+' : ''}${delta} LP`,
                            champion: selfPart?.championName || '',
                            mode: modeName,
                            verified: true,
                            exact: true
                        });
                        if (db.entries.length > 250) db.entries.length = 250;
                    }
                } catch { }
            }
        }
        snap[qKey] = { absLp: currAbs, total: currTotal, ts: Date.now() };
    }
    saveLpTracker();
}

ipcMain.handle('scraper:get-recent-lp', async (_, name, region, queueType, liveRanks, puuid) => {
    const db = loadLpTracker();
    const [scraped] = await Promise.all([
        scraper.getRecentLPGains(name, region, queueType, liveRanks).catch(() => [])
    ]);
    const trackedList = (db.entries || []).filter(e => !puuid || e.puuid === puuid);
    if (trackedList.length === 0) return scraped;

    // Exact LCU-tracked per-game LP overrides estimates for matching gameIds
    const byId = new Map();
    (scraped || []).forEach(g => byId.set(String(g.gameId), g));
    trackedList.forEach(t => byId.set(String(t.gameId), { ...byId.get(String(t.gameId)), ...t }));
    return [...byId.values()].sort((a, b) => (b.gameCreation || 0) - (a.gameCreation || 0));
});
ipcMain.handle('scraper:batch-ranks', async (_, entries, region) => scraper.getBatchSummonerRanks(entries, region));
ipcMain.handle('scraper:get-external-mastery', async (_, puuidOrName, region) => scraper.getExternalMastery(puuidOrName, region));
ipcMain.handle('scraper:clear-cache', async () => {
    try {
        if (scraper.fs.existsSync(scraper.cacheFile)) scraper.fs.unlinkSync(scraper.cacheFile);
        if (scraper.fs.existsSync(scraper.globalDataCacheFile)) scraper.fs.unlinkSync(scraper.globalDataCacheFile);
        scraper.statsCache.clear();
        scraper.dataCache.clear();
        scraper.memCache?.clear?.();
        return true;
    } catch (e) {
        console.error("Failed to clear scraper cache", e);
        return false;
    }
});

ipcMain.handle('lcu:get-ranked-stats', async (_, puuid) => {
    if (puuid && puuid.startsWith('ext~')) return scraper.getRankedStats(puuid);
    const stats = await lcu.getRankedStats(puuid);
    if (stats?.queueMap) trackRankedLpChange(puuid, stats).catch(() => { });
    return stats;
});

ipcMain.handle('lcu:get-challenger-league', async (_, queue) => lcu.getChallengerLeague(queue));
ipcMain.handle('lcu:accept-match', async () => lcu.acceptMatch());
ipcMain.handle('lcu:update-summoner-spells', async (_, s1, s2) => lcu.setSummonerSpells(s1, s2));

let manualRuneImportLock = { champId: 0, locked: false };

ipcMain.handle('lcu:import-runes-manual', async (_, buildRunes, champName, targetRole) => {
    try {
        if (!buildRunes || !buildRunes.primary || !buildRunes.active) return false;
        const primaryStyleId = parseInt(buildRunes.primary);
        const selectedPerkIds = buildRunes.active.map(id => parseInt(id)).filter(id => !isNaN(id));

        if (primaryStyleId && selectedPerkIds.length >= 4) {
            const pages = await lcu.getRunePages();
            if (!pages || !pages.find) return false;
            const oraclePage = pages.find(p => p.name.startsWith('Oracle'));
            const capRole = targetRole ? targetRole.charAt(0).toUpperCase() + targetRole.slice(1).toLowerCase() : 'Meta';

            const pageData = {
                name: `Oracle ${champName || 'Manual'} ${capRole}`,
                primaryStyleId: primaryStyleId,
                subStyleId: parseInt(buildRunes.secondary) || 8200,
                selectedPerkIds: selectedPerkIds.slice(0, 9),
                current: true
            };

            if (oraclePage) await lcu.deleteRunePage(oraclePage.id);
            let postRes = await lcu.postRunePage(pageData);

            if (!postRes || postRes.errorCode) {
                const editablePages = pages.filter(p => p.isEditable && !p.name.startsWith('Oracle'));
                if (editablePages.length > 0) {
                    await lcu.deleteRunePage(editablePages[0].id);
                    postRes = await lcu.postRunePage(pageData);
                }
            }

            if (postRes && postRes.id) {
                await lcu.setCurrentRunePage(postRes.id);
            }
            // Prevent auto-import from overwriting user's manually selected rune page
            manualRuneImportLock = { champId: lastLockedChampId || 0, locked: true };
            return true;
        }
    } catch (err) {
        console.error("[Manual Import] Failed:", err.message);
    }
    return false;
});

ipcMain.handle('lcu:get-match-history', async (_, puuid, beg = 0, end = 60, queueType) => {
    if (puuid && puuid.startsWith('ext~')) {
        const parts = puuid.split('~');
        return scraper.getMatchHistory(puuid, parts[2] || 'EUW', queueType || 'all');
    }
    return lcu.getMatchHistory(puuid, beg, end);
});

ipcMain.handle('lcu:get-tft-match-history', async (_, puuid, beg = 0, end = 30) => {
    if (!puuid || String(puuid).startsWith('ext~')) return [];
    return lcu.getTftMatchHistory(puuid, beg, end);
});

ipcMain.handle('lcu:get-champion-mastery', async (_, puuid) => {
    if (puuid && puuid.startsWith('ext~')) return scraper.getExternalMastery(puuid);
    const lcuList = await lcu.getChampionMastery(puuid).catch(() => null);
    if (Array.isArray(lcuList) && lcuList.length > 0) return lcuList;
    return [];
});

ipcMain.handle('lcu:get-game', async (_, gameId) => lcu.getGame(gameId));
ipcMain.handle('lcu:get-timeline', async (_, gameId) => lcu.getTimeline(gameId));
ipcMain.handle('lcu:get-gameflow-phase', async () => lcu.getGameFlowPhase());
ipcMain.handle('lcu:get-champ-select-session', async () => lcu.getChampSelectSession());
ipcMain.handle('lcu:get-gameflow-session', async () => lcu.getGameFlowSession());
ipcMain.handle('lcu:get-friends', async () => lcu.getFriends());
ipcMain.handle('lcu:get-conversations', async () => lcu.getConversations());
ipcMain.handle('lcu:get-conversation-messages', async (_, id) => lcu.getConversationMessages(id));
ipcMain.handle('lcu:send-message', async (_, { id, body }) => lcu.sendMessage(id, body));
ipcMain.handle('lcu:mark-messages-as-read', async (_, id) => lcu.markMessagesAsRead(id));
ipcMain.handle('lcu:spectate', async (_, puuid) => lcu.spectate(puuid));
ipcMain.handle('lcu:get-replay-metadata', async (_, gameId) => lcu.getReplayMetadata(gameId));
ipcMain.handle('lcu:watch-replay', async (_, gameId) => lcu.watchReplay(gameId));
ipcMain.handle('lcu:download-replay', async (_, { gameId, platformId }) => lcu.downloadReplay(gameId, platformId));

ipcMain.handle('lcu:get-owned-skins', async (_, summonerId) => lcu.getOwnedSkins(summonerId));
ipcMain.handle('lcu:get-owned-wards', async (_, summonerId) => lcu.getOwnedWards(summonerId));
ipcMain.handle('lcu:get-owned-icons', async (_, summonerId) => lcu.getOwnedIcons(summonerId));
ipcMain.handle('lcu:get-champions', async (_, summonerId) => {
    try {
        return await lcu._request('GET', `/lol-champions/v1/inventories/${summonerId}/champions-minimal`);
    } catch (e) { return null; }
});

ipcMain.handle('live:get-all-data', async () => liveApi.getAllGameData());
ipcMain.handle('live:get-active-player', async () => liveApi.getActivePlayer());
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('live:get-player-list', async () => liveApi.getPlayerList());

ipcMain.handle('riot:get-match-history', async (_, { puuid, region, count }) => riotApi.getMatchHistory(puuid, region, count));
ipcMain.handle('riot:get-match-details', async (_, { matchId, region }) => riotApi.getMatchDetails(matchId, region));
ipcMain.handle('riot:get-league-entries', async (_, { summonerId, region }) => riotApi.getLeagueEntries(summonerId, region));
ipcMain.handle('scraper:get-match-history', async (_, puuid, region, queueType, maxPages, startPage = 0, includeTimeline = false) => scraper.getMatchHistory(puuid, region, queueType, maxPages, startPage, includeTimeline));
ipcMain.handle('scraper:get-match-timeline', async (_, matchId) => scraper.getExternalMatchTimeline(matchId));
ipcMain.handle('scraper:get-match-details', async (_, matchUrl) => scraper.getExternalMatchDetails(matchUrl));

// lazy handler moved to the bottom of the file

ipcMain.handle('app:get-auto-launch', () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle('app:set-auto-launch', (_, open) => {
    const isDev = !app.isPackaged;
    if (isDev) {
        console.log("[Main] Skipping auto-launch set in dev mode");
        return false;
    }
    app.setLoginItemSettings({
        openAtLogin: open,
        path: process.execPath,
        args: ['--hidden']
    });
    return app.getLoginItemSettings().openAtLogin;
});

ipcMain.handle('app:update-settings', (_, newSettings) => {
    currentSettings = { ...currentSettings, ...newSettings };
    try {
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(currentSettings, null, 2));
    } catch (err) {
        console.error("Failed to save settings:", err);
    }
    broadcastVoiceSettings(currentSettings);
    return currentSettings;
});

ipcMain.handle('app:quit', () => {
    isAppQuitting = true;
    app.quit();
});
ipcMain.handle('app:minimize', () => {
    if (mainWindow) fadeOutAndHide(mainWindow);
});

ipcMain.handle('app:open-url', (_, url) => {
    if (url) {
        shell.openExternal(url);
    }
});

ipcMain.on('app:open-internal-url', (_, url) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('app:open-internal-url', url);
        if (!mainWindow.isVisible()) {
            mainWindow.show();
        } else if (mainWindow.isMinimized()) {
            mainWindow.restore();
        }
        mainWindow.focus();
    }
});

ipcMain.on('app:navigate-to-profile', (_, name) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('app:navigate-to-profile', name);
        if (!mainWindow.isVisible()) {
            mainWindow.show();
        } else if (mainWindow.isMinimized()) {
            mainWindow.restore();
        }
        mainWindow.focus();
    }
});

let currentRegisteredShortcut = null;
let currentLoadingShortcut = null;
let activeTrackerKeySig = null;
let cachedHasLolProc = false;
let lastAltBAt = 0;
let lastAltOAt = 0;

function shortcutToKeySpec(shortcutStr = 'Alt+O', fallbackVKey = 79) {
    const parts = String(shortcutStr || '').split('+').map(p => p.trim().toUpperCase()).filter(Boolean);
    let modMask = 0;
    let vkey = fallbackVKey;
    for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (i < parts.length - 1) {
            if (p === 'ALT') modMask |= 1;
            else if (p === 'CTRL' || p === 'CONTROL' || p === 'COMMANDORCONTROL' || p === 'CMDORCTRL') modMask |= 2;
            else if (p === 'SHIFT') modMask |= 4;
        } else {
            if (p.length === 1 && p >= 'A' && p <= 'Z') vkey = p.charCodeAt(0);
            else if (p.length === 1 && p >= '0' && p <= '9') vkey = p.charCodeAt(0);
            else if (p.startsWith('F') && /^F\d{1,2}$/.test(p)) {
                const num = parseInt(p.slice(1), 10);
                if (num >= 1 && num <= 12) vkey = 0x6F + num;
            }
        }
    }
    return { vkey, modMask };
}

async function handleToggleLoadingOverlay() {
    const now = Date.now();
    if (now - lastAltBAt < 450) return;
    lastAltBAt = now;

    const liveCheck = await liveApi.getAllGameData().catch(() => null);
    const inActiveGame = lastPhase === 'GameStart' || lastPhase === 'InProgress' || lastPhase === 'Reconnect' || cachedHasLolProc || Boolean(liveCheck?.allPlayers?.length);
    const settings = getSettings();
    if (!inActiveGame && !settings.testMode) {
        return; // Only allow toggling during an active game or test mode
    }
    if (settings.loadingScreenEnabled !== false) {
        if (loadingWindow && !loadingWindow.isDestroyed()) {
            if (loadingWindow.isVisible()) {
                loadingWindow.hide();
                loadingWindow.userHidden = true;
                loadingWindow.manualOpen = false;
            } else {
                const display = screen.getPrimaryDisplay();
                const winBounds = loadingWindow.getBounds();
                loadingWindow.setBounds({
                    x: Math.round(display.bounds.x + (display.bounds.width - winBounds.width) / 2),
                    y: Math.round(display.bounds.y + (display.bounds.height - winBounds.height) / 2),
                    width: winBounds.width,
                    height: winBounds.height
                });
                loadingWindow.userHidden = false;
                loadingWindow.manualOpen = true;
                loadingWindow.showInactive();
                loadingWindow.setAlwaysOnTop(true, 'screen-saver', 1);
                loadingWindow.setIgnoreMouseEvents(false);
                loadingWindow.webContents.send('loading:refresh');
            }
        } else {
            createLoadingWindow();
            loadingWindow.userHidden = false;
            loadingWindow.manualOpen = true;
            loadingWindow.webContents.once('did-finish-load', () => {
                const display = screen.getPrimaryDisplay();
                const winBounds = loadingWindow.getBounds();
                loadingWindow.setBounds({
                    x: Math.round(display.bounds.x + (display.bounds.width - winBounds.width) / 2),
                    y: Math.round(display.bounds.y + (display.bounds.height - winBounds.height) / 2),
                    width: winBounds.width,
                    height: winBounds.height
                });
                loadingWindow.showInactive();
                loadingWindow.setAlwaysOnTop(true, 'screen-saver', 1);
                loadingWindow.setIgnoreMouseEvents(false);
                loadingWindow.webContents.send('loading:refresh');
            });
        }
    }
}

async function handleTriggerWinrateShortcut() {
    const now = Date.now();
    if (now - lastAltOAt < 450) return;
    lastAltOAt = now;

    console.log('[Shortcut] Winrate prediction triggered!');
    const liveCheck = await liveApi.getAllGameData().catch(() => null);
    const settings = getSettings();
    const inActiveGame = lastPhase === 'InProgress' || lastPhase === 'GameStart' || lastPhase === 'Reconnect' || cachedHasLolProc || Boolean(liveCheck?.allPlayers?.length);
    if (!inActiveGame && !settings.testMode) {
        console.log(`[Shortcut] Ignored: Not in game (phase: ${lastPhase})`);
        return;
    }
    if (!ingameWindow || ingameWindow.isDestroyed()) {
        createInGameWindow();
        ingameWindow.webContents.once('did-finish-load', () => {
            const display = screen.getPrimaryDisplay();
            ingameWindow.setBounds(display.bounds);
            if (!ingameWindow.isVisible()) ingameWindow.showInactive();
            ingameWindow.setAlwaysOnTop(true, 'screen-saver', 1);
            ingameWindow.webContents.send('shortcut:force-winrate');
        });
    } else {
        const display = screen.getPrimaryDisplay();
        ingameWindow.setBounds(display.bounds);
        if (!ingameWindow.isVisible()) {
            ingameWindow.showInactive();
        }
        ingameWindow.setAlwaysOnTop(true, 'screen-saver', 1);
        ingameWindow.webContents.send('shortcut:force-winrate');
    }
}

function registerGlobalShortcuts(winrateArg = null, loadingArg = null) {
    let winrateStr = winrateArg;
    let loadingStr = loadingArg;
    if (winrateArg && typeof winrateArg === 'object') {
        winrateStr = winrateArg.winrateShortcut || winrateArg.winProbabilityShortcut;
        loadingStr = winrateArg.loadingShortcut;
    }
    const stored = getSettings() || {};
    const requestedWinrate = String(winrateStr || stored.winrateShortcut || 'Alt+O').trim() || 'Alt+O';
    const requestedLoading = String(loadingStr || stored.loadingShortcut || 'Alt+B').trim() || 'Alt+B';
    currentRegisteredShortcut = requestedWinrate;
    currentLoadingShortcut = requestedLoading;
    console.log(`[Main] registering global shortcuts: winrate=${currentRegisteredShortcut}, loading=${currentLoadingShortcut}`);
    try {
        globalShortcut.unregisterAll();
        try { globalShortcut.register(currentLoadingShortcut, handleToggleLoadingOverlay); } catch (e) { }
        try { globalShortcut.register(currentRegisteredShortcut, handleTriggerWinrateShortcut); } catch (e) { }
        const wSpec = shortcutToKeySpec(currentRegisteredShortcut, 79);
        const lSpec = shortcutToKeySpec(currentLoadingShortcut, 66);
        const nextSig = `${wSpec.vkey}:${wSpec.modMask}|${lSpec.vkey}:${lSpec.modMask}`;
        if (activeWindowTrackerProcess && activeTrackerKeySig !== nextSig) {
            startActiveWindowTracker();
        }
        return true;
    } catch (e) {
        console.error("Shortcut registration failed", e);
        return false;
    }
}

ipcMain.handle('app:register-shortcut', (_, shortcutPayload) => {
    try {
        const s = getSettings() || {};
        if (shortcutPayload && typeof shortcutPayload === 'object') {
            if (shortcutPayload.winrateShortcut) s.winrateShortcut = shortcutPayload.winrateShortcut;
            if (shortcutPayload.loadingShortcut) s.loadingShortcut = shortcutPayload.loadingShortcut;
        } else if (typeof shortcutPayload === 'string' && shortcutPayload.trim()) {
            s.winrateShortcut = shortcutPayload.trim();
        }
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2));
        currentSettings = { ...currentSettings, ...s };
    } catch (e) { }
    return registerGlobalShortcuts(shortcutPayload);
});
ipcMain.handle('app:update-winrate-shortcut', (_, winrateShortcut) => {
    try {
        const s = getSettings() || {};
        s.winrateShortcut = winrateShortcut;
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2));
        currentSettings = { ...currentSettings, winrateShortcut };
    } catch (e) { }
    return registerGlobalShortcuts(winrateShortcut, currentLoadingShortcut);
});
ipcMain.handle('app:update-loading-shortcut', (_, loadingShortcut) => {
    try {
        const s = getSettings() || {};
        s.loadingShortcut = loadingShortcut;
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2));
        currentSettings = { ...currentSettings, loadingShortcut };
    } catch (e) { }
    return registerGlobalShortcuts(currentRegisteredShortcut, loadingShortcut);
});

const SETTINGS_PATH = path.join(path.join(app.getPath('userData'), 'settings.json'));

const getSettings = () => {
    try {
        if (fs.existsSync(SETTINGS_PATH)) return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
    } catch (e) { console.error(e); }
    return {};
};

let currentSettings = getSettings(); // Initialize currentSettings

ipcMain.handle('app:get-settings', () => currentSettings);

ipcMain.handle('app:set-settings', (_, settings) => {
    try {
        fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2));
        if (settings.riotApiKey) riotApi.setKey(settings.riotApiKey);
        currentSettings = { ...currentSettings, ...settings }; // Update currentSettings
        broadcastVoiceSettings(currentSettings);
        return true;
    } catch (e) { console.error(e); return false; }
});

// --- Admin Local Server for Push Notifications ---
const http = require('http');
const adminServer = http.createServer((req, res) => {
    // Cross-Origin headers for a local HTML file to hit this endpoint
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    if (req.method === 'POST' && req.url === '/broadcast') {
        let body = '';
        req.on('data', chunk => body += chunk.toString());
        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                const notifId = data.id || Date.now();
                const notifPayload = {
                    id: notifId,
                    type: 'system',
                    title: data.title || 'ORACLE ADMIN',
                    name: data.name || data.message || 'Nouvelle notification',
                    status: data.status || 'Message système',
                    tag: data.tag || 'ANNONCE',
                    lucideName: data.lucideName || 'Bell',
                    duration: data.duration || 10000,
                    iconColor: data.color || 'bg-indigo-500 shadow-indigo-500/50',
                    borderColor: data.color || 'bg-indigo-500 shadow-indigo-500/50',
                    imageUrl: data.imageUrl || null,
                    url: data.url || null
                };

                // Forward to GLOBAL DB for all online and offline users
                const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
                const targetApi = isDev ? 'http://localhost:3000/api' : 'https://flores-studio.tekao.fr/api';
                fetch(`${targetApi}/broadcast`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                }).catch(err => console.error("[Admin] Failed to send to API", err));

                // Send to Notification Center Locally (instant preview)
                if (mainWindow) {
                    mainWindow.webContents.send('admin:broadcast', notifPayload);
                }

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, message: 'Broadcast sent locally' }));
            } catch (e) {
                res.writeHead(400); res.end('Invalid JSON');
            }
        });
    } else {
        res.writeHead(404); res.end();
    }
});

adminServer.listen(31337, '127.0.0.1', () => {
    console.log('[Main] Admin Broadcaster listening on http://127.0.0.1:31337');
});

ipcMain.on('settings:updated', (_, settings) => {
    BrowserWindow.getAllWindows().forEach(win => {
        if (win.webContents.id !== _.sender.id && !win.isDestroyed()) { win.webContents.send('settings:sync', settings); }
    });
});

// --- CHAMP SELECT AUTOMATION ---
let lastPhase = null;
let lastLockedChampId = 0;
let lastLockedSpells = { spell1Id: 0, spell2Id: 0 };
let champMap = {};

async function updateChampMap() {
    try {
        const summoner = await lcu.getCurrentSummoner();
        if (!summoner) return;
        const champs = await lcu._request('GET', `/lol-champions/v1/inventories/${summoner.summonerId}/champions-minimal`);
        if (champs && Array.isArray(champs)) {
            champs.forEach(c => {
                // Use alias (English/Internal) for scraper, fallback to name
                champMap[c.id] = c.alias || c.name;
            });
        }
    } catch (e) { console.error("[Monitor] Failed to update champ map", e); }
}

async function getPerkMapping() {
    const perks = await lcu._request('GET', '/lol-perks/v1/perks');
    const styles = await lcu._request('GET', '/lol-perks/v1/styles');
    return { perks, styles };
}

async function monitorGameLoop() {
    try {
        const phase = await lcu.getGameFlowPhase();
        if (!phase) return;

        if (phase !== lastPhase) {
            console.log(`[Monitor] Phase changed: ${lastPhase} -> ${phase}`);
            lastPhase = phase;

            if (phase === 'ReadyCheck') {
                const settings = getSettings();
                console.log(`[Monitor] ReadyCheck detected. Auto-accept setting: ${settings.autoAccept}`);
                if (settings.autoAccept) {
                    console.log("[Monitor] Auto-accepting match...");
                    // Try multiple times for robustness
                    lcu.acceptMatch().catch(() => { });
                    setTimeout(() => lcu.acceptMatch().catch(() => { }), 500);
                    setTimeout(() => lcu.acceptMatch().catch(() => { }), 1000);
                }
            }

            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('lcu:phase-changed', phase);
            }
            if (typeof updateDiscordActivity === 'function') {
                updateDiscordActivity(phase);
            }
            if (phase === 'ChampSelect') await updateChampMap();

            if (phase === 'InProgress') {
                if (!ingameWindow) createInGameWindow();
                if (isLeagueForeground) ingameWindow.showInactive();
                else if (ingameWindow.isVisible()) ingameWindow.hide();

                if (lastLockedChampId) {
                    const champName = champMap[lastLockedChampId];
                    if (champName) {
                        ingameWindow.webContents.send('ingame:update', { champName, spells: lastLockedSpells });
                    }
                } else {
                    ingameWindow.webContents.send('ingame:update', null);
                }
            } else if (!['ChampSelect', 'GameStart', 'InProgress', 'Reconnect', 'WaitingForStats'].includes(phase)) {
                if (ingameWindow && !ingameWindow.isDestroyed() && ingameWindow.isVisible()) {
                    fadeOutAndHide(ingameWindow);
                }
            }

            const settings = getSettings();
            if (phase === 'GameStart') {
                if (settings.loadingScreenEnabled !== false) {
                    if (!loadingWindow) createLoadingWindow();
                    if (!loadingWindow.userHidden && isLeagueForeground) {
                        loadingWindow.showInactive();
                        loadingWindow.setIgnoreMouseEvents(false);
                    }
                }
            } else {
                if (loadingWindow && !loadingWindow.isDestroyed() && loadingWindow.isVisible() && !loadingWindow.manualOpen) {
                    fadeOutAndHide(loadingWindow);
                }
                if (loadingWindow && !['GameStart', 'InProgress', 'Reconnect'].includes(phase)) {
                    loadingWindow.userHidden = false; // Reset for next game
                    loadingWindow.manualOpen = false;
                }
            }

            if (!['ChampSelect', 'GameStart', 'InProgress', 'Reconnect', 'WaitingForStats'].includes(phase)) {
                lastLockedChampId = 0; // Reset
                lastLockedSpells = { spell1Id: 0, spell2Id: 0 };
                manualRuneImportLock = { champId: 0, locked: false };
            }
        }

        if (phase === 'ChampSelect') {
            const session = await lcu.getChampSelectSession();
            if (!session) return;

            const me = session.myTeam.find(p => p.cellId === session.localPlayerCellId);
            if (!me) {
                if (session.localPlayerCellId === undefined) console.log("[Monitor] localPlayerCellId is undefined");
                return;
            }

            if (me.championId > 0 && me.championId !== lastLockedChampId) {
                console.log(`[Monitor] Champion Change Detected: ${me.championId} (${champMap[me.championId] || 'Unknown'})`);
                if (manualRuneImportLock.champId && manualRuneImportLock.champId !== me.championId) {
                    manualRuneImportLock = { champId: 0, locked: false };
                }
                lastLockedChampId = me.championId;
                lastLockedSpells = { spell1Id: me.spell1Id, spell2Id: me.spell2Id };

                const settings = getSettings();
                console.log(`[Monitor] Current Settings: Flash=${settings.flashPosition}, AutoRunes=${settings.autoImportRunes}`);

                const champName = champMap[me.championId];
                if (!champName) {
                    console.log("[Monitor] Champion name not found in map, skipping automation.");
                    return;
                }

                // 1. FLASH POSITIONING (Gauche = slot 1 / 'LEFT' or 'D', Droite = slot 2 / 'RIGHT' or 'F')
                const flashSide = (settings.flashPosition === 'D' || settings.flashPosition === 'LEFT')
                    ? 'LEFT'
                    : ((settings.flashPosition === 'F' || settings.flashPosition === 'RIGHT') ? 'RIGHT' : null);

                if (flashSide) {
                    const FLASH_ID = 4;
                    try {
                        if (flashSide === 'LEFT' && me.spell1Id !== FLASH_ID) {
                            await lcu.setSummonerSpells(FLASH_ID, me.spell2Id === FLASH_ID ? 21 : me.spell2Id);
                        } else if (flashSide === 'RIGHT' && me.spell2Id !== FLASH_ID) {
                            await lcu.setSummonerSpells(me.spell1Id === FLASH_ID ? 21 : me.spell1Id, FLASH_ID);
                        }
                    } catch (err) { console.error("[Monitor] Flash Swap Failed:", err.message); }
                }

                // 2. AUTO RUNES (respect manual override lock)
                if (settings.autoImportRunes && !(manualRuneImportLock.locked && manualRuneImportLock.champId === me.championId)) {
                    console.log(`[Monitor] Importing runes & spells for ${champName}...`);
                    try {
                        const targetRoleRaw = me.assignedPosition ? me.assignedPosition.toLowerCase() : null;
                        const roleMapping = { 'utility': 'support', 'bottom': 'adc', 'middle': 'mid', 'jungle': 'jungle', 'top': 'top' };
                        const mappedRole = targetRoleRaw ? roleMapping[targetRoleRaw] : null;
                        const validRole = ['top', 'jungle', 'mid', 'adc', 'support'].includes(mappedRole) ? mappedRole : null;

                        const build = await scraper.getChampionBuild(champName, validRole);

                        if (build && !build.error) {
                            // Summs update logic
                            if (build.spells && build.spells.length >= 2) {
                                let s1 = parseInt(build.spells[0]);
                                let s2 = parseInt(build.spells[1]);

                                if (flashSide === 'LEFT' && s2 === 4) {
                                    s2 = s1; s1 = 4;
                                } else if (flashSide === 'RIGHT' && s1 === 4) {
                                    s1 = s2; s2 = 4;
                                }

                                if (me.spell1Id !== s1 || me.spell2Id !== s2) {
                                    console.log(`[Monitor] Updating Summoner Spells to ${s1}, ${s2}`);
                                    await lcu.setSummonerSpells(s1, s2);
                                    me.spell1Id = s1;
                                    me.spell2Id = s2;
                                }
                            }
                        }

                        // Only auto-import when valid build runes exist (never invent fallback runes)
                        if (build && !build.error && build.runes && build.runes.primary && Array.isArray(build.runes.active) && build.runes.active.length >= 6) {
                            if (manualRuneImportLock.locked && manualRuneImportLock.champId === me.championId) {
                                console.log(`[Monitor] Skipping auto-runes due to manual import lock for ${champName}.`);
                                return;
                            }
                            const primaryStyleId = parseInt(build.runes.primary);
                            const selectedPerkIds = build.runes.active.map(id => parseInt(id)).filter(id => !isNaN(id));

                            if (primaryStyleId && selectedPerkIds.length >= 6) {
                                const pages = await lcu.getRunePages();
                                const oraclePage = pages.find(p => p.name.startsWith('Oracle'));

                                const effRole = build.role || validRole || 'Meta';
                                const capRole = effRole.charAt(0).toUpperCase() + effRole.slice(1).toLowerCase();
                                const pageData = {
                                    name: `Oracle ${champName} ${capRole}`,
                                    primaryStyleId: primaryStyleId,
                                    subStyleId: parseInt(build.runes.secondary) || 8200,
                                    selectedPerkIds: selectedPerkIds.slice(0, 9),
                                    current: true
                                };

                                if (oraclePage) {
                                    await lcu.deleteRunePage(oraclePage.id);
                                }

                                let postRes = await lcu.postRunePage(pageData);

                                if (!postRes || postRes.errorCode) {
                                    const editablePages = pages.filter(p => p.isEditable && !p.name.startsWith('Oracle'));
                                    if (editablePages.length > 0) {
                                        await lcu.deleteRunePage(editablePages[0].id);
                                        postRes = await lcu.postRunePage(pageData);
                                    }
                                }

                                if (postRes && postRes.id) {
                                    await lcu.setCurrentRunePage(postRes.id);
                                }

                                console.log(`[Monitor] Runes successfully imported and selected for ${champName} (${capRole})`);
                            }
                        } else {
                            console.log(`[Monitor] Valid build/runes not found for ${champName}, refusing fallback rune import.`);
                        }
                    } catch (err) { console.error("[Monitor] Rune Import Failed:", err.message); }
                }
            }
        }
    } catch (e) {
        if (e.message && !e.message.includes('404')) console.error("[Monitor] Loop Error:", e.message);
    }
}

// Start loops
let monitorTickCount = 0;
setInterval(() => {
    monitorTickCount++;
    // When LoL isn't running, check every ~4s instead of 2s (via zero-spawn lockfile)
    if (!lcu.credentials && !lcu.clientProcessHint && (monitorTickCount % 2 !== 0)) return;
    monitorGameLoop();
}, 2000); // Optimized polling rate (auto-accept + phase tracking)

let prevFriendsMap = {};
async function monitorSocialLoop() {
    try {
        if (!lcu.credentials) return;
        const settings = getSettings();
        if (settings.socialOverlayEnabled === false) return;

        const friends = await lcu.getFriends();
        if (!friends || !Array.isArray(friends)) return;

        let anyChanges = false;

        friends.forEach(f => {
            const pid = f.puuid || f.id;
            const prev = prevFriendsMap[pid];
            if (!prev) {
                prevFriendsMap[pid] = {
                    availability: f.availability,
                    gameStatus: f.lol?.gameStatus || ''
                };
            } else {
                let changed = false;
                let toastType = 'general';
                let toastTitle = 'AMI EN LIGNE';
                let toastStatus = '';

                // Connect/Disconnect detection
                if (prev.availability !== f.availability) {
                    if (prev.availability === 'offline' && f.availability !== 'offline') {
                        toastTitle = 'AMI CONNECTÉ';
                        toastType = 'connect';
                        toastStatus = 'Vient de se connecter';
                        changed = true;
                    } else if (prev.availability !== 'offline' && f.availability === 'offline') {
                        toastTitle = 'AMI DÉCONNECTÉ';
                        toastType = 'disconnect';
                        toastStatus = 'Vient de se déconnecter';
                        changed = true;
                    }
                    // For 'away' or 'dnd', we only trigger if not actively jumping into a game state
                    // Because launching a game also forces 'dnd', which we handle in gameStatus checks instead.
                    else if (f.availability === 'away') {
                        toastTitle = 'MODIFICATION STATUT';
                        toastType = 'away';
                        toastStatus = 'Est maintenant absent';
                        changed = true;
                    }
                }

                // In-Game state detection has higher priority
                const currGameStatus = f.lol?.gameStatus || '';
                if (prev.gameStatus !== currGameStatus && currGameStatus !== '') {
                    if (currGameStatus === 'inGame') {
                        toastTitle = 'EN PARTIE';
                        toastType = 'game';
                        toastStatus = 'Vient de lancer une partie';
                        changed = true;
                    } else if (currGameStatus === 'hosting') {
                        toastTitle = 'DANS UN SALON';
                        toastType = 'game';
                        toastStatus = 'Vient de créer un salon';
                        changed = true;
                    } else if (currGameStatus === 'championSelect') {
                        toastTitle = 'SÉLECTION CHAMPIONS';
                        toastType = 'game';
                        toastStatus = 'Dans la sélection des champions';
                        changed = true;
                    } else if (currGameStatus === 'inQueue' || currGameStatus === 'matchmaking') {
                        toastTitle = 'EN RECHERCHE';
                        toastType = 'game';
                        toastStatus = 'En file d\'attente';
                        changed = true;
                    }
                }

                if (changed && toastStatus) {
                    const iconId = f.icon || 1;
                    const iconUrl = `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/${iconId}.jpg`;
                    const data = {
                        name: f.gameName || f.name,
                        title: toastTitle,
                        status: toastStatus,
                        icon: iconUrl,
                        type: toastType
                    };

                    if (!toastWindow || toastWindow.isDestroyed()) {
                        createToastWindow();
                    }
                    if (!toastWindowReady) {
                        pendingToasts.push(data);
                    } else {
                        toastWindow.showInactive();
                        toastWindow.setFocusable(false);
                        toastWindow.setAlwaysOnTop(true, 'screen-saver');
                        toastWindow.webContents.send('social:new-toast', data);
                    }
                }

                prevFriendsMap[pid] = {
                    availability: f.availability,
                    gameStatus: currGameStatus
                };
            }
        });

    } catch (e) {
        if (e.message && !e.message.includes('404')) console.error("[Monitor] Social Loop Error", e.message);
    }
}

let activeWindowTrackerProcess = null;
let isLeagueForeground = false;

function startActiveWindowTracker() {
    const { spawn } = require('child_process');
    const path = require('path');
    if (activeWindowTrackerProcess) {
        try { activeWindowTrackerProcess.kill(); } catch { }
        activeWindowTrackerProcess = null;
    }
    const psScriptPath = path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'active_tracker.ps1');
    const initSettings = getSettings() || {};
    const wSpec = shortcutToKeySpec(currentRegisteredShortcut || initSettings.winrateShortcut || 'Alt+O', 79);
    const lSpec = shortcutToKeySpec(currentLoadingShortcut || initSettings.loadingShortcut || 'Alt+B', 66);
    activeTrackerKeySig = `${wSpec.vkey}:${wSpec.modMask}|${lSpec.vkey}:${lSpec.modMask}`;

    try {
        activeWindowTrackerProcess = spawn('powershell.exe', [
            '-NoProfile',
            '-ExecutionPolicy', 'Bypass',
            '-File', psScriptPath,
            '-ParentPid', process.pid.toString(),
            '-WinrateVKey', String(wSpec.vkey),
            '-WinrateModMask', String(wSpec.modMask),
            '-LoadingVKey', String(lSpec.vkey),
            '-LoadingModMask', String(lSpec.modMask)
        ]);

        let psBuffer = '';
        activeWindowTrackerProcess.stdout.setEncoding('utf8');
        activeWindowTrackerProcess.stdout.on('data', (data) => {
            psBuffer += data;
            const lines = psBuffer.split(/\r?\n/);
            psBuffer = lines.pop() || '';
            const nonEmpty = lines.filter(l => l.trim());
            if (nonEmpty.length === 0) return;

            let statusLine = null;
            for (const rawLine of nonEmpty) {
                const trimmed = rawLine.trim();
                if (trimmed === 'CLIENT|1') {
                    lcu.setClientDetected(true);
                } else if (trimmed === 'CLIENT|0') {
                    lcu.setClientDetected(false);
                } else if (trimmed.startsWith('LOCKFILE|')) {
                    lcu.setLockfileHint(trimmed.slice(9));
                } else if (trimmed === 'KEY|LOADING' || trimmed === 'KEY|B') {
                    handleToggleLoadingOverlay();
                } else if (trimmed === 'KEY|WINRATE') {
                    handleTriggerWinrateShortcut();
                } else if (trimmed === 'MOUSE|UP') {
                    stopActiveWindowDrag(true);
                    stopWidgetMainDrag();
                    if (ingameWindow && !ingameWindow.isDestroyed()) {
                        dragLockedWinIds.delete(ingameWindow.id);
                    }
                } else {
                    statusLine = trimmed;
                }
            }
            if (!statusLine) return;

            let fgHwnd = 0;
            let rawRest = statusLine;
            if (statusLine.startsWith('HWND|')) {
                const idx2 = statusLine.indexOf('|', 5);
                if (idx2 !== -1) {
                    fgHwnd = parseInt(statusLine.slice(5, idx2), 10) || 0;
                    rawRest = statusLine.slice(idx2 + 1);
                }
            }

            const getWinHwnd = (w) => {
                try {
                    if (!w || w.isDestroyed()) return 0;
                    const buf = w.getNativeWindowHandle();
                    return buf.readUInt32LE(0);
                } catch {
                    return 0;
                }
            };

            const parts = rawRest.split('|');
            const name = (parts[0] || '').toLowerCase().trim();
            const hasLolProc = parts.length >= 3 ? parts[1].trim() === '1' : false;
            cachedHasLolProc = hasLolProc;
            const title = (parts.length >= 3 ? parts.slice(2).join('|') : parts.slice(1).join('|') || '').toLowerCase().trim();

            const loadingHwnd = getWinHwnd(loadingWindow);
            const ingameHwnd = getWinHwnd(ingameWindow);
            const voiceHwnd = getWinHwnd(voiceWindow);
            const mainHwnd = getWinHwnd(mainWindow);

            // Strict foreground match: ONLY League of Legends game window or Oracle's own overlay HWNDs
            const isLeagueGame = name === 'league of legends'
                || name === 'league of legends.exe'
                || title === 'league of legends (tm) client'
                || title.includes('league of legends (tm)');
            const isGameOverlaySelf = (fgHwnd > 0 && (fgHwnd === loadingHwnd || fgHwnd === ingameHwnd || fgHwnd === voiceHwnd))
                || (hasLolProc
                    && (name === 'oracle' || name === 'electron' || name === 'oracle lol tracker')
                    && (title === 'oracle ingame' || title === 'oracle loading screen' || title === 'oracle loading' || title === 'oracle voice'));
            const isOracleApp = (fgHwnd > 0 && (fgHwnd === mainHwnd || fgHwnd === loadingHwnd))
                || ((name === 'oracle' || name === 'electron' || name === 'oracle lol tracker') && title.includes('oracle'));

            isLeagueForeground = isLeagueGame || isGameOverlaySelf;
            const st = getSettings() || {};
            const isTest = !!st.testMode;
            const shouldShow = isLeagueForeground || isTest;
            const shouldShowLoading = isLeagueForeground || (fgHwnd > 0 && fgHwnd === loadingHwnd) || (Boolean(loadingWindow?.manualOpen) && isOracleApp) || isTest;

            if (loadingWindow && !loadingWindow.isDestroyed()) {
                const isVisible = loadingWindow.isVisible();
                const inGameOrTest = ['GameStart', 'InProgress', 'Reconnect'].includes(lastPhase) || cachedHasLolProc || isTest;
                const wantLoading = ((lastPhase === 'GameStart' && !loadingWindow.userHidden)
                    || (inGameOrTest && loadingWindow.manualOpen && !loadingWindow.userHidden))
                    && (st.loadingScreenEnabled !== false);
                if (wantLoading || (isTest && !loadingWindow.userHidden)) {
                    if (shouldShowLoading) {
                        if (!isVisible) {
                            loadingWindow.showInactive();
                            loadingWindow.setAlwaysOnTop(true, 'screen-saver', 1);
                            try { loadingWindow.webContents.send('overlay:visibility-changed', true); } catch { }
                        }
                    } else if (isVisible) {
                        loadingWindow.hide();
                        try { loadingWindow.webContents.send('overlay:visibility-changed', false); } catch { }
                    }
                } else if (isVisible) {
                    loadingWindow.hide();
                    try { loadingWindow.webContents.send('overlay:visibility-changed', false); } catch { }
                }
            }

            if (ingameWindow && !ingameWindow.isDestroyed()) {
                const isVisible = ingameWindow.isVisible();
                if (['InProgress', 'GameStart'].includes(lastPhase) || isTest) {
                    if (shouldShow) {
                        if (!isVisible) {
                            ingameWindow.showInactive();
                            ingameWindow.setAlwaysOnTop(true, 'screen-saver', 1);
                            try { ingameWindow.webContents.send('overlay:visibility-changed', true); } catch { }
                        }
                    } else if (!shouldShow && isVisible) {
                        ingameWindow.hide();
                        try { ingameWindow.webContents.send('overlay:visibility-changed', false); } catch { }
                    }
                } else if (isVisible) {
                    ingameWindow.hide();
                    try { ingameWindow.webContents.send('overlay:visibility-changed', false); } catch { }
                }
            }

            // Always keep legacy liveWindow hidden so hardcoded duplicate widgets never appear
            if (liveWindow && !liveWindow.isDestroyed() && liveWindow.isVisible()) {
                liveWindow.hide();
            }
            // Note: musicWindow is intentionally NEVER hidden when outside the game
        });

        activeWindowTrackerProcess.stderr.on('data', (err) => {
            // console.error("PS Tracker error:", err.toString());
        });

        activeWindowTrackerProcess.on('error', (err) => {
            console.error('Failed to start active window tracker:', err);
        });
    } catch (err) {
        console.error('Failed to init active tracker', err);
    }

    // --- AUTO SHOW ON LOL START (singleton interval so restarts of tracker never leak timers) ---
    if (!global.__oracleAutoShowInterval) {
        global.__oracleAutoShowInterval = setInterval(async () => {
            const settings = getSettings();
            if (settings.autoShowOnLolStart === false) return;
            if (!mainWindow || mainWindow.isVisible() || isAppQuitting) return;
            if (!lcu.credentials && !lcu.clientProcessHint) return;

            const isLcuConnected = Boolean(lcu.credentials) || await lcu.connect();
            if (isLcuConnected && mainWindow && !mainWindow.isVisible() && !isAppQuitting) {
                console.log("[Main] LoL detected and app hidden. Showing app...");
                mainWindow.show();
                mainWindow.focus();
            }
        }, 5000);
    }
}

setInterval(monitorSocialLoop, 8000);

app.whenReady().then(() => {
    const { session } = require('electron');

    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        callback(true); // Auto-approve all permissions, especially 'media' for microphone
    });
    session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
        return true;
    });

    const settings = getSettings();
    if (settings.testMode) {
        // Always start cleanly with testMode disabled so overlays never linger outside League of Legends
        try {
            const cleanSettings = { ...settings, testMode: false };
            fs.writeFileSync(SETTINGS_PATH, JSON.stringify(cleanSettings, null, 2));
            currentSettings = { ...currentSettings, testMode: false };
        } catch (e) { }
    }
    if (settings.riotApiKey) riotApi.setKey(settings.riotApiKey);

    // Initialize global shortcuts instantly without waiting for renderer IPC
    registerGlobalShortcuts(settings.winrateShortcut || 'Alt+O', settings.loadingShortcut || 'Alt+B');

    createMainWindow();
    // toastWindow and ingameWindow are created lazily when first triggered/entering game to save ~300MB RAM & startup CPU

    // Create System Tray
    const iconPath = path.join(__dirname, 'icon.png');
    const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    tray = new Tray(icon);
    const contextMenu = Menu.buildFromTemplate([
        { label: 'Ouvrir Oracle', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } } },
        { type: 'separator' },
        { label: 'Quitter Oracle', click: () => { isAppQuitting = true; app.quit(); } }
    ]);
    tray.setToolTip('Oracle LoL Tracker');
    tray.setContextMenu(contextMenu);
    tray.on('click', () => {
        if (mainWindow) {
            mainWindow.isVisible() ? fadeOutAndHide(mainWindow) : (mainWindow.show() || mainWindow.focus());
        }
    });

    if (settings.voiceAssistantEnabled !== false) {
        createVoiceWindow();
    }

    // start Active Window Tracker is disabled or kept below

    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow(); });

    startActiveWindowTracker();
    startOverlayHitTestLoop();

    // Auto Updater logic
    autoUpdater.autoDownload = true;
    autoUpdater.checkForUpdatesAndNotify();

    autoUpdater.on('update-downloaded', (info) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('show-update-modal', info.version);
        }
    });
});

ipcMain.handle('app:install-update', () => {
    autoUpdater.quitAndInstall();
});

ipcMain.handle('app:check-updates', async () => {
    try {
        const res = await autoUpdater.checkForUpdates();
        return { success: true, info: res ? res.updateInfo.version : 'Up-to-date' };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('app:show-live', () => {
    // Legacy liveWindow disabled in favor of ingameWindow (InGameHelper.jsx) to prevent duplicate hardcoded prediction popups
    if (liveWindow && !liveWindow.isDestroyed() && liveWindow.isVisible()) {
        liveWindow.hide();
    }
});

ipcMain.handle('app:hide-live', () => {
    if (liveWindow && !liveWindow.isDestroyed()) liveWindow.hide();
});

ipcMain.handle('app:open-draft', () => {
    if (!draftWindow) createDraftWindow();
    else draftWindow.show();
});

ipcMain.handle('media:get-track', async () => {
    return await media.getSpotifyTrack();
});

ipcMain.handle('media:run-action', async (e, action) => {
    return await media.runPs(action);
});

ipcMain.handle('media:seek', async (e, targetMs) => {
    const path = require('path');
    const { exec } = require('child_process');
    const scriptPath = path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'media_seek.py');
    return new Promise((resolve) => {
        exec(`python "${scriptPath}" ${targetMs}`, (err, stdout) => {
            resolve(!err);
        });
    });
});

// --- Discord Rich Presence ---
const DiscordRPC = require('discord-rpc');
// Vous devez remplacer ce clientId par celui de votre application créée sur le Discord Developer Portal 
// (nommée "Oracle : LOL TRACKER") pour que ça affiche le bon titre complet en haut.
const clientId = '1477019062658924756';
DiscordRPC.register(clientId);
const rpc = new DiscordRPC.Client({ transport: 'ipc' });
const startTimestamp = new Date();

function updateDiscordActivity(phase) {
    if (!rpc) return;
    let detailsTxt = 'Dans les menus';
    if (phase === 'ChampSelect') detailsTxt = 'Sélection des champions';
    else if (phase === 'InProgress' || phase === 'GameStart' || phase === 'InGame' || phase === 'Reconnect') detailsTxt = 'En partie';
    else if (phase === 'Matchmaking') detailsTxt = "En file d'attente";
    else if (phase === 'Lobby') detailsTxt = 'Dans un salon';
    else if (phase === 'EndOfGame') detailsTxt = 'Stats de fin de partie';

    if (!rpc || !rpc.transport) return;
    try {
        rpc.setActivity({
            details: detailsTxt,
            state: 'V1.0.0',
            startTimestamp,
            largeImageKey: 'oracle_logo', // L'asset devra s'appeler 'oracle_logo' sur Discord
            largeImageText: 'Oracle',
            instance: false,
            buttons: [
                { label: 'Voir le site Web', url: 'https://oracle.tekao.fr' }
            ]
        });
    } catch (err) {
        console.error('[Discord RPC] Error setting activity:', err);
    }
}

rpc.on('ready', () => {
    console.log('[Discord RPC] Connected and ready');
    updateDiscordActivity(lastPhase || 'None');
});

// Tentative de connexion (Silencieux si Discord n'est pas ouvert ou ID invalide)
rpc.login({ clientId }).catch(err => console.log('[Discord RPC] Could not connect:', err.message));

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    stopVoiceSttWorker();
    [voiceWindow, musicWindow, loadingWindow, ingameWindow, toastWindow].forEach(w => {
        try { if (w && !w.isDestroyed()) w.destroy(); } catch { }
    });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
