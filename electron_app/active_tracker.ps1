param (
    [int]$ParentPid,
    [int]$WinrateVKey = 79,
    [int]$WinrateModMask = 1,
    [int]$LoadingVKey = 66,
    [int]$LoadingModMask = 1
)

Add-Type @"
  using System;
  using System.Runtime.InteropServices;
  using System.Text;
  public class Win32 {
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    public static extern int GetWindowThreadProcessId(IntPtr hWnd, out int lpdwProcessId);
    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll")]
    public static extern short GetAsyncKeyState(int vKey);
  }
"@

$tick = 0
$cachedHasLol = "0"
$lastHasClient = ""
$lastPid = -1
$cachedProcName = ""
$lastSentStatus = ""
$bWasDown = $false
$wWasDown = $false
$lmbWasDown = $false
$sb = New-Object System.Text.StringBuilder(256)

while ($true) {
    $lmbState = [Win32]::GetAsyncKeyState(0x01)
    $lmbDown = (($lmbState -band 0x8000) -ne 0)
    if ($lmbDown) {
        $lmbWasDown = $true
    } elseif ($lmbWasDown) {
        $lmbWasDown = $false
        [Console]::WriteLine("MOUSE|UP")
        [Console]::Out.Flush()
    }
    if ($ParentPid -gt 0 -and ($tick % 35 -eq 0)) {
        $parent = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
        if (-not $parent) { Exit }
    }

    if ($tick % 35 -eq 0) {
        $lolProcs = [System.Diagnostics.Process]::GetProcessesByName("League of Legends")
        $cachedHasLol = if ($lolProcs -and $lolProcs.Length -gt 0) { "1" } else { "0" }
        $clientProcs = [System.Diagnostics.Process]::GetProcessesByName("LeagueClientUx")
        $hasClient = if ($clientProcs -and $clientProcs.Length -gt 0) { "1" } else { "0" }
        if ($hasClient -ne $lastHasClient) {
            $lastHasClient = $hasClient
            [Console]::WriteLine("CLIENT|" + $hasClient)
            if ($hasClient -eq "1") {
                try {
                    $exePath = $clientProcs[0].MainModule.FileName
                    if ($exePath) {
                        $lfDir = Split-Path -Parent $exePath
                        if ($lfDir) { [Console]::WriteLine("LOCKFILE|" + (Join-Path $lfDir "lockfile")) }
                    }
                } catch {}
            }
            [Console]::Out.Flush()
        }
    }
    $tick++

    $hwnd = [Win32]::GetForegroundWindow()
    $procName = ""
    $title = ""
    if ($hwnd -ne [IntPtr]::Zero) {
        $sb.Clear() | Out-Null
        [Win32]::GetWindowText($hwnd, $sb, $sb.Capacity) | Out-Null
        $title = $sb.ToString()
        
        $pidVal = 0
        [Win32]::GetWindowThreadProcessId($hwnd, [ref]$pidVal) | Out-Null
        if ($pidVal -ne $lastPid) {
            $lastPid = $pidVal
            $proc = Get-Process -Id $pidVal -ErrorAction SilentlyContinue
            $cachedProcName = if ($proc) { $proc.ProcessName } else { "" }
        }
        $procName = $cachedProcName
        if (-not $procName -and $cachedHasLol -eq "1" -and $title -like "*League of Legends*") {
            $procName = "League of Legends"
        }

        $statusStr = "HWND|" + ([int64]$hwnd) + "|" + $procName + "|" + $cachedHasLol + "|" + $title
        if ($statusStr -ne $lastSentStatus) {
            $lastSentStatus = $statusStr
            [Console]::WriteLine($statusStr)
            [Console]::Out.Flush()
        }
    } else {
        $statusStr = "HWND|0||" + $cachedHasLol + "|"
        if ($statusStr -ne $lastSentStatus) {
            $lastSentStatus = $statusStr
            [Console]::WriteLine($statusStr)
            [Console]::Out.Flush()
        }
    }

    $isLolOrOracle = ($procName -match "League of Legends|Oracle|Electron") -or ($title -like "*League of Legends*") -or ($title -like "*Oracle*")
    if ($isLolOrOracle) {
        $curMask = 0
        if (([Win32]::GetAsyncKeyState(0x12) -band 0x8000) -ne 0) { $curMask += 1 }
        if (([Win32]::GetAsyncKeyState(0x11) -band 0x8000) -ne 0) { $curMask += 2 }
        if (([Win32]::GetAsyncKeyState(0x10) -band 0x8000) -ne 0) { $curMask += 4 }

        if ($LoadingVKey -gt 0 -and $curMask -eq $LoadingModMask) {
            $bState = [Win32]::GetAsyncKeyState($LoadingVKey)
            $bDown = (($bState -band 0x8000) -ne 0) -or (($bState -band 0x0001) -ne 0)
            if ($bDown -and -not $bWasDown) {
                $bWasDown = $true
                [Console]::WriteLine("KEY|LOADING")
                [Console]::Out.Flush()
            } elseif (-not (($bState -band 0x8000) -ne 0)) {
                $bWasDown = $false
            }
        } else {
            $bWasDown = $false
        }

        if ($WinrateVKey -gt 0 -and $curMask -eq $WinrateModMask) {
            $wState = [Win32]::GetAsyncKeyState($WinrateVKey)
            $wDown = (($wState -band 0x8000) -ne 0) -or (($wState -band 0x0001) -ne 0)
            if ($wDown -and -not $wWasDown) {
                $wWasDown = $true
                [Console]::WriteLine("KEY|WINRATE")
                [Console]::Out.Flush()
            } elseif (-not (($wState -band 0x8000) -ne 0)) {
                $wWasDown = $false
            }
        } else {
            $wWasDown = $false
        }
    } else {
        $bWasDown = $false
        $wWasDown = $false
    }
    
    $sleepMs = if ($lmbWasDown -or $cachedHasLol -eq "1") { 65 } else { 220 }
    Start-Sleep -Milliseconds $sleepMs
}
