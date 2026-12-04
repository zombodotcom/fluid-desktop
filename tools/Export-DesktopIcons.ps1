# Exports every desktop item (user + public desktop) as a 128px PNG icon with alpha,
# plus icons.js for the wallpaper and launch-map.json for the launcher helper.
param(
    [string]$OutDir = (Split-Path $PSScriptRoot -Parent),
    [string]$StateDir = (Join-Path $env:LOCALAPPDATA 'FluidDesktop')
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force (Join-Path $OutDir 'icons'), $StateDir | Out-Null

if (-not ('FluidIcons' -as [type])) {
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class FluidIcons {
    [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr phbm); }
    [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx, cy; }
    [StructLayout(LayoutKind.Sequential)] struct BITMAP { public int bmType, bmWidth, bmHeight, bmWidthBytes; public ushort bmPlanes, bmBitsPixel; public IntPtr bmBits; }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);
    [DllImport("gdi32.dll")] static extern int GetObject(IntPtr h, int c, out BITMAP bm);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);

    // Returns "r,g,b" of the icon's dominant (saturation-weighted) colour.
    public static string Save(string parsingName, string pngPath, int size) {
        IShellItemImageFactory f;
        SHCreateItemFromParsingName(parsingName, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out f);
        IntPtr hbm;
        int hr = f.GetImage(new SIZE { cx = size, cy = size }, 0x4 /*ICONONLY*/, out hbm);
        if (hr != 0) Marshal.ThrowExceptionForHR(hr);
        try {
            BITMAP bm; GetObject(hbm, Marshal.SizeOf(typeof(BITMAP)), out bm);
            int w = bm.bmWidth, h = bm.bmHeight, stride = bm.bmWidthBytes;
            byte[] px = new byte[stride * h];
            Marshal.Copy(bm.bmBits, px, 0, px.Length);
            using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
                var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                double sr = 0, sg = 0, sb = 0, sw = 0;
                byte[] row = new byte[w * 4];
                for (int y = 0; y < h; y++) {
                    // DIB sections from the shell are bottom-up
                    int src = (h - 1 - y) * stride;
                    for (int x = 0; x < w; x++) {
                        int i = src + x * 4;
                        byte b = px[i], g = px[i + 1], r = px[i + 2], a = px[i + 3];
                        if (a > 0 && a < 255) { // un-premultiply
                            r = (byte)Math.Min(255, r * 255 / a); g = (byte)Math.Min(255, g * 255 / a); b = (byte)Math.Min(255, b * 255 / a);
                        }
                        row[x * 4] = b; row[x * 4 + 1] = g; row[x * 4 + 2] = r; row[x * 4 + 3] = a;
                        if (a > 128) {
                            int mx = Math.Max(r, Math.Max(g, b)), mn = Math.Min(r, Math.Min(g, b));
                            double wt = (mx - mn) / 255.0 + 0.02;
                            sr += r * wt; sg += g * wt; sb += b * wt; sw += wt;
                        }
                    }
                    Marshal.Copy(row, 0, data.Scan0 + y * data.Stride, row.Length);
                }
                bmp.UnlockBits(data);
                bmp.Save(pngPath, ImageFormat.Png);
                if (sw == 0) return "120,180,255";
                return string.Format("{0},{1},{2}", (int)(sr / sw), (int)(sg / sw), (int)(sb / sw));
            }
        } finally { DeleteObject(hbm); }
    }
}
'@
}

$desktops = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'))
$items = foreach ($d in $desktops) {
    Get-ChildItem -LiteralPath $d -Force | Where-Object { $_.Name -ne 'desktop.ini' -and -not ($_.Attributes -band [IO.FileAttributes]::Hidden) }
}

$token = $null
$mapPath = Join-Path $StateDir 'launch-map.json'
if (Test-Path $mapPath) { $token = (Get-Content $mapPath -Raw | ConvertFrom-Json).token }
if (-not $token) { $token = [guid]::NewGuid().ToString('N') }

$sha = [Security.Cryptography.SHA1]::Create()
function Get-Id([string]$s) { ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($s.ToLower())) | Select-Object -First 6 | ForEach-Object { $_.ToString('x2') }) -join '' }

$entries = New-Object System.Collections.ArrayList
$map = @{}
function Add-Item($parsing, $launch, $name, $kind) {
    $id = Get-Id $parsing
    $png = Join-Path $OutDir "icons\$id.png"
    try { $rgb = [FluidIcons]::Save($parsing, $png, 128) } catch { Write-Warning "icon failed for $name : $_"; return }
    [void]$entries.Add([ordered]@{ id = $id; name = $name; kind = $kind; img = "icons/$id.png"; color = $rgb })
    $map[$id] = $launch
}

foreach ($it in ($items | Sort-Object @{e={-not $_.PSIsContainer}}, Name)) {
    $name = $it.Name
    if (-not $it.PSIsContainer -and $it.Extension -in '.lnk', '.url') { $name = $it.BaseName }
    $kind = if ($it.PSIsContainer) { 'folder' } else { 'file' }
    Add-Item $it.FullName $it.FullName $name $kind
}
Add-Item '::{645FF040-5081-101B-9F08-00AA002F954E}' 'shell:RecycleBinFolder' 'Recycle Bin' 'bin'

# Clean up icons that no longer exist
$keep = @($entries | ForEach-Object { "$($_.id).png" })
Get-ChildItem (Join-Path $OutDir 'icons') -Filter *.png | Where-Object { $_.Name -notin $keep } | Remove-Item -Force

$js = "window.FLUID_DESKTOP = " + (@{ token = $token; port = 47823; icons = @($entries) } | ConvertTo-Json -Depth 5 -Compress) + ";"
Set-Content -LiteralPath (Join-Path $OutDir 'icons.js') -Value $js -Encoding UTF8
@{ token = $token; items = $map } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $mapPath -Encoding UTF8
"exported $($entries.Count) icons"
