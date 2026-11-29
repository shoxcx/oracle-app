param (
    [int]$ParentPid,
    [int]$WinrateVKey = 79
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
$lastPid = -1
$cachedProcName = ""
$bWasDown = $false
$wWasDown = $false
$lmbWasDown = $false
$lastEmitTick = 0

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
    if ($ParentPid -gt 0 -and ($tick % 25 -eq 0)) {
        $parent = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
        if (-not $parent) { Exit }
    }

    if ($tick % 25 -eq 0) {
        $lolProcs = [System.Diagnostics.Process]::GetProcessesByName("League of Legends")
        $cachedHasLol = if ($lolProcs -and $lolProcs.Length -gt 0) { "1" } else { "0" }
    }
    $tick++

    $hwnd = [Win32]::GetForegroundWindow()
    $procName = ""
    $title = ""
    if ($hwnd -ne [IntPtr]::Zero) {
        $sb = New-Object System.Text.StringBuilder(256)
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

        if ($tick % 4 -eq 0) {
            [Console]::WriteLine("HWND|" + ([int64]$hwnd) + "|" + $procName + "|" + $cachedHasLol + "|" + $title)
            [Console]::Out.Flush()
        }
    } else {
        if ($tick % 4 -eq 0) {
            [Console]::WriteLine("HWND|0||" + $cachedHasLol + "|")
            [Console]::Out.Flush()
        }
    }

    $isLolOrOracle = ($procName -match "League of Legends|Oracle|Electron") -or ($title -like "*League of Legends*") -or ($title -like "*Oracle*")
    if ($isLolOrOracle) {
        $altState = [Win32]::GetAsyncKeyState(0x12)
        $altDown = (($altState -band 0x8000) -ne 0)
        if ($altDown) {
            $bState = [Win32]::GetAsyncKeyState(0x42)
            $bDown = (($bState -band 0x8000) -ne 0) -or (($bState -band 0x0001) -ne 0)
            if ($bDown -and -not $bWasDown) {
                $bWasDown = $true
                [Console]::WriteLine("KEY|B")
                [Console]::Out.Flush()
            } elseif (-not (($bState -band 0x8000) -ne 0)) {
                $bWasDown = $false
            }

            if ($WinrateVKey -gt 0) {
                $wState = [Win32]::GetAsyncKeyState($WinrateVKey)
                $wDown = (($wState -band 0x8000) -ne 0) -or (($wState -band 0x0001) -ne 0)
                if ($wDown -and -not $wWasDown) {
                    $wWasDown = $true
                    [Console]::WriteLine("KEY|WINRATE")
                    [Console]::Out.Flush()
                } elseif (-not (($wState -band 0x8000) -ne 0)) {
                    $wWasDown = $false
                }
            }
        } else {
            $bWasDown = $false
            $wWasDown = $false
        }
    } else {
        $bWasDown = $false
        $wWasDown = $false
    }
    
    Start-Sleep -Milliseconds 50
}
