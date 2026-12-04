# Fluid Desktop installer
# Run from this folder:  powershell -ExecutionPolicy Bypass -File .\install.ps1
param(
    [switch]$KeepDesktopIcons,   # don't hide the normal Windows icons
    [int]$Monitor = 1,           # Lively screen number
    [ValidateSet('fluid', 'hill')]
    [string]$Wallpaper = 'fluid', # which one to start with (both get installed)
    [switch]$OfflineLibrary,      # also install Kiwix (offline Wikipedia & more) without asking
    [switch]$NoQuestions          # never prompt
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

# 4. Link both wallpapers into Lively's library (they show up in Lively's list) and apply one
$libRoot = "$env:LOCALAPPDATA\Lively Wallpaper\Library\wallpapers"
$lib = Join-Path $libRoot 'fluid-desktop'
$hill = Join-Path $libRoot 'hill-billboards'
if (-not (Test-Path $lib)) { New-Item -ItemType Junction -Path $lib -Target $here | Out-Null }
if (-not (Test-Path $hill)) { New-Item -ItemType Junction -Path $hill -Target (Join-Path $here 'hill-billboards') | Out-Null }
& $lively setwp --file $(if ($Wallpaper -eq 'hill') { $hill } else { $lib }) --monitor $Monitor

# 5. The launcher helper hides the normal desktop icons only while Fluid Desktop is showing
#    (they live in the fluid then) and brings them back on any other wallpaper.
if ($KeepDesktopIcons) { Write-Host "Note: icons auto-hide only while Fluid Desktop is on screen." }

# 6. Optional: an offline library (Kiwix: Wikipedia, Wiktionary, Stack Exchange, books... no internet needed)
$wantLib = $OfflineLibrary
if (-not $wantLib -and -not $NoQuestions) {
    Write-Host ""
    Write-Host "Want an OFFLINE LIBRARY too? (Kiwix: all of Wikipedia, how-tos, books, works with no internet)" -ForegroundColor Cyan
    $wantLib = (Read-Host "Install Kiwix? [y/N]") -match '^(y|yes)$'
}
if ($wantLib) {
    winget install --id 9P8SLZ4J979J --source msstore --accept-package-agreements --accept-source-agreements
    Write-Host @"
Kiwix installed. Open it, go to its library and download packs. Good picks (sizes shown in the app):
  - Wikipedia (English) top articles, with pictures  : the best first download
  - Wikipedia mini (every article's intro)           : ~13 GB
  - Wikipedia no-pictures (every article, full text) : ~50 GB
  - Wikipedia everything (with pictures)             : ~110 GB
  - Wiktionary, Wikivoyage, WikiHow, iFixit repair guides, Project Gutenberg books,
    Stack Exchange (superuser, askubuntu...), Khan Academy, TED talks, WikiMed medical
"@ -ForegroundColor Gray
}

Write-Host "Installed Fluid Desktop + The Hill + Billboards. Switch between them in Lively. Triple-click empty space on Fluid Desktop for pool!" -ForegroundColor Green
