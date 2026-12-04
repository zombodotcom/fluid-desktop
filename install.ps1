# Fluid Desktop installer
# Run from this folder:  powershell -ExecutionPolicy Bypass -File .\install.ps1
param(
    [switch]$KeepDesktopIcons,   # don't hide the normal Windows icons
    [int]$Monitor = 1            # Lively screen number
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot

# 1. Lively Wallpaper
$lively = @("$env:ProgramFiles\Lively Wallpaper\Lively.exe", "$env:LOCALAPPDATA\Programs\Lively Wallpaper\Lively.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $lively) {
    Write-Host "Installing Lively Wallpaper..." -ForegroundColor Cyan
    winget install --id rocksdanister.LivelyWallpaper -e --accept-package-agreements --accept-source-agreements
    $lively = "$env:ProgramFiles\Lively Wallpaper\Lively.exe"
    Start-Process $lively; Start-Sleep 8
}

# 2. Python (only needed so double-clicking an icon can open it)
$pyw = $null
foreach ($c in 'pythonw.exe', 'pyw.exe') { $cmd = Get-Command $c -ErrorAction SilentlyContinue; if ($cmd) { $pyw = $cmd.Source; break } }
if (-not $pyw) {
    $found = Get-ChildItem "C:\Python3*\pythonw.exe", "$env:LOCALAPPDATA\Programs\Python\Python3*\pythonw.exe" -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($found) { $pyw = $found.FullName }
}
if (-not $pyw) {
    Write-Host "Installing Python (for the icon launcher)..." -ForegroundColor Cyan
    winget install --id Python.Python.3.13 -e --accept-package-agreements --accept-source-agreements
    $pyw = Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\pythonw.exe" | Select-Object -Last 1 -ExpandProperty FullName
}

# 3. Icons + launcher helper (runs at logon, localhost only)
powershell -NoProfile -ExecutionPolicy Bypass -File "$here\tools\Export-DesktopIcons.ps1" -OutDir $here
$action = New-ScheduledTaskAction -Execute $pyw -Argument "`"$here\tools\launcher.py`" `"$here`""
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -MultipleInstances IgnoreNew -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'Fluid Desktop Launcher' -Action $action -Settings $set -Force `
    -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) `
    -Description 'Opens desktop items clicked in the Fluid Desktop wallpaper (localhost only)' | Out-Null
Start-ScheduledTask 'Fluid Desktop Launcher'

# 4. Link this folder into Lively's library and apply it
$lib = "$env:LOCALAPPDATA\Lively Wallpaper\Library\wallpapers\fluid-desktop"
if (-not (Test-Path $lib)) { New-Item -ItemType Junction -Path $lib -Target $here | Out-Null }
& $lively setwp --file $lib --monitor $Monitor

# 5. Hide the normal desktop icons (they now live in the fluid)
if (-not $KeepDesktopIcons) {
    Add-Type @'
using System; using System.Runtime.InteropServices;
public class FdDesk {
  [DllImport("user32.dll")] static extern IntPtr FindWindow(string c, string w);
  [DllImport("user32.dll")] static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string w);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  static IntPtr DefView() {
    IntPtr v = FindWindowEx(FindWindow("Progman", null), IntPtr.Zero, "SHELLDLL_DefView", null), w = IntPtr.Zero;
    while (v == IntPtr.Zero && (w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null)) != IntPtr.Zero)
      v = FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null);
    return v;
  }
  public static void Hide() {
    IntPtr d = DefView();
    if (IsWindowVisible(FindWindowEx(d, IntPtr.Zero, "SysListView32", null))) SendMessage(d, 0x111, (IntPtr)0x7402, IntPtr.Zero);
  }
}
'@
    [FdDesk]::Hide()
}
Write-Host "Fluid Desktop installed. Right-click desktop > View > Show desktop icons to bring the normal ones back." -ForegroundColor Green
