const { exec, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const coverCache = new Map();
let pythonFailed = false;
let psWorker = null;
let psIdleTimer = null;
let lastTrackResult = null;
let lastTrackAt = 0;

function runPs(action) {
    const fnMapping = {
        'playpause': 'PlayPause()',
        'next': 'Next()',
        'prev': 'Prev()'
    };

    if (!fnMapping[action]) return Promise.reject("Invalid action");

    const psScript = `
$code = @"
using System;
using System.Runtime.InteropServices;
public class VK {
    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo);
    public static void PlayPause() { keybd_event(0xB3, 0, 0, 0); keybd_event(0xB3, 0, 2, 0); }
    public static void Next() { keybd_event(0xB0, 0, 0, 0); keybd_event(0xB0, 0, 2, 0); }
    public static void Prev() { keybd_event(0xB1, 0, 0, 0); keybd_event(0xB1, 0, 2, 0); }
}
"@;
Add-Type -TypeDefinition $code;
[VK]::${fnMapping[action]};
    `;

    const scriptRoot = path.join(os.tmpdir(), 'oracle_media_action.ps1');
    fs.writeFileSync(scriptRoot, psScript);

    return new Promise((resolve) => {
        exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptRoot}"`, (err) => {
            if (err) console.log(err);
            resolve();
        });
    });
}

function ensurePsLoopScript() {
    const psPath = path.join(os.tmpdir(), 'oracle_media_daemon_v2.ps1');
    if (fs.existsSync(psPath)) return psPath;
    const psCode = `
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$winRtReady = $false
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
    Function AwaitOp($WinRtTask, $ResultType) {
        $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
        $netTask = $asTask.Invoke($null, @($WinRtTask))
        $netTask.Wait(1200) | Out-Null
        return $netTask.Result
    }
    [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
    $winRtReady = $true
} catch {}

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line -or $line -eq 'EXIT') { break }
    $emitted = $false
    if ($winRtReady) {
        try {
            $mgr = AwaitOp ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
            $sess = $mgr.GetCurrentSession()
            if ($sess) {
                $props = AwaitOp ($sess.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
                $pb = $sess.GetPlaybackInfo()
                $tl = $sess.GetTimelineProperties()
                $isPlaying = ($pb.PlaybackStatus -eq [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus]::Playing)
                $posMs = [int]($tl.Position.TotalMilliseconds)
                $durMs = [int]($tl.EndTime.TotalMilliseconds)
                if ($props.Title) {
                    Write-Output (@{ artist = [string]$props.Artist; title = [string]$props.Title; isPlaying = $isPlaying; positionMs = $posMs; durationMs = $durMs } | ConvertTo-Json -Compress)
                    [Console]::Out.Flush()
                    $emitted = $true
                }
            }
        } catch {}
    }
    if (-not $emitted) {
        $sp = [System.Diagnostics.Process]::GetProcessesByName("Spotify") | Where-Object { $_.MainWindowTitle -and $_.MainWindowTitle -ne "Spotify Free" -and $_.MainWindowTitle -ne "Spotify Premium" -and $_.MainWindowTitle -ne "Spotify" } | Select-Object -First 1
        if ($sp) {
            $parts = $sp.MainWindowTitle -split ' - ', 2
            if ($parts.Count -eq 2) {
                Write-Output (@{ artist = $parts[0].Trim(); title = $parts[1].Trim(); isPlaying = $true; positionMs = 0; durationMs = 0 } | ConvertTo-Json -Compress)
                [Console]::Out.Flush()
                $emitted = $true
            }
        }
    }
    if (-not $emitted) {
        Write-Output '{"error":"No session"}'
        [Console]::Out.Flush()
    }
}
`;
    try { fs.writeFileSync(psPath, psCode, 'utf8'); } catch (e) {}
    return psPath;
}

let psPendingQueue = [];
function getTrackViaPowerShell() {
    if (psIdleTimer) clearTimeout(psIdleTimer);
    psIdleTimer = setTimeout(() => {
        if (psWorker) {
            try { psWorker.stdin.write('EXIT\n'); psWorker.kill(); } catch (e) {}
            psWorker = null;
        }
        psPendingQueue.forEach(r => r(null));
        psPendingQueue = [];
    }, 30000);

    return new Promise((resolve) => {
        if (!psWorker || psWorker.killed) {
            const psPath = ensurePsLoopScript();
            psWorker = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath], {
                windowsHide: true,
                stdio: ['pipe', 'pipe', 'ignore']
            });
            let buf = '';
            psWorker.stdout.setEncoding('utf8');
            psWorker.stdout.on('data', (chunk) => {
                buf += chunk;
                const lines = buf.split(/\r?\n/);
                buf = lines.pop() || '';
                for (const l of lines) {
                    const cb = psPendingQueue.shift();
                    if (!cb) continue;
                    try {
                        const parsed = JSON.parse(l.trim());
                        cb((parsed && !parsed.error && parsed.title) ? parsed : null);
                    } catch (e) {
                        cb(null);
                    }
                }
            });
            psWorker.on('exit', () => {
                psWorker = null;
                while (psPendingQueue.length) {
                    const cb = psPendingQueue.shift();
                    if (cb) cb(null);
                }
            });
        }

        const timer = setTimeout(() => {
            const idx = psPendingQueue.indexOf(wrappedResolve);
            if (idx !== -1) psPendingQueue.splice(idx, 1);
            resolve(null);
        }, 2000);

        const wrappedResolve = (val) => {
            clearTimeout(timer);
            resolve(val);
        };

        psPendingQueue.push(wrappedResolve);
        try {
            psWorker.stdin.write('TICK\n');
        } catch (e) {
            const idx = psPendingQueue.indexOf(wrappedResolve);
            if (idx !== -1) psPendingQueue.splice(idx, 1);
            clearTimeout(timer);
            resolve(null);
        }
    });
}

async function enrichCover(data) {
    let cover = data.cover || null;
    if (!cover && data.title) {
        const cKey = `${data.artist || ''}|${data.title}`.toLowerCase();
        if (coverCache.has(cKey)) {
            cover = coverCache.get(cKey);
        } else {
            try {
                const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent((data.artist || '') + ' ' + data.title)}&entity=song&limit=1`;
                const itunesRes = await fetch(searchUrl);
                const itunesJson = await itunesRes.json();
                if (itunesJson?.results?.length > 0) {
                    cover = itunesJson.results[0].artworkUrl100.replace('100x100', '300x300');
                }
            } catch (e) {}
            if (coverCache.size > 100) coverCache.clear();
            coverCache.set(cKey, cover || null);
        }
    }
    return {
        artist: data.artist || 'Spotify',
        title: data.title,
        isPlaying: !!data.isPlaying,
        cover,
        durationMs: data.durationMs || 0,
        positionMs: data.positionMs || 0
    };
}

async function getSpotifyTrack() {
    if (Date.now() - lastTrackAt < 1200 && lastTrackResult) {
        return lastTrackResult;
    }

    if (!pythonFailed) {
        const pyRes = await new Promise((resolve) => {
            const scriptPath = path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'media_info.py');
            exec(`python "${scriptPath}"`, { encoding: 'utf8', timeout: 2000 }, async (err, stdout) => {
                if (!err && stdout) {
                    try {
                        const data = JSON.parse(stdout.trim());
                        if (data && !data.error && data.title) return resolve(await enrichCover(data));
                    } catch (e) {}
                }
                if (err) pythonFailed = true;
                resolve(null);
            });
        });
        if (pyRes) {
            lastTrackResult = pyRes;
            lastTrackAt = Date.now();
            return pyRes;
        }
    }

    const psData = await getTrackViaPowerShell();
    const out = (psData && psData.title)
        ? await enrichCover(psData)
        : { title: 'En pause', artist: 'Spotify', isPlaying: false, cover: null, durationMs: 0, positionMs: 0 };
    lastTrackResult = out;
    lastTrackAt = Date.now();
    return out;
}

module.exports = { runPs, getSpotifyTrack };
