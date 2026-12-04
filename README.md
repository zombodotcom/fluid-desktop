# Fluid Desktop

Two live wallpapers for [Lively Wallpaper](https://github.com/rocksdanister/lively) on Windows 10/11.

### 🌊 Fluid Desktop
Your **desktop icons live inside a WebGL fluid**:
- swirls, mouse movement and music push the icons around like debris in a current
- moving icons stir the fluid with a trail in their own colour
- grab and throw icons: they bump into each other and drift back home
- double-click an icon to open it; click empty space to splash
- **🎱 Desktop Pool**: triple-click empty space and your icons become pool balls. Drag anywhere to aim,
  release to shoot, sink them in the corner and middle pockets. ✕ at the top to go back.

### ⛰ The Hill + Billboards
The shader-generated hill, now with **roadside billboards** that ride along the terrain:
your desktop items (double-click a billboard to open it), what's playing on Spotify, and silly ads.
Turn billboards off in Customise for the clean hill.

## Install

1. Download the latest release (**Source code (zip)**) and unzip it somewhere permanent, e.g. `Documents\fluid-desktop`.
2. Open PowerShell in that folder and run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```

   It installs Lively Wallpaper and Python if you don't have them, exports your desktop icons,
   starts the small helper, and adds **both** wallpapers to Lively's list.
   Add `-Wallpaper hill` to start with the hill, or `-Monitor 2` for another screen.

Switch wallpapers in Lively. Right-click the wallpaper → **Customise** to tweak (icon flow strength,
icon size, labels, pool mode, billboard count, and all the usual settings).

While Fluid Desktop is on screen, the normal Windows desktop icons are hidden (they're in the fluid).
On any other wallpaper they come back automatically.

## How opening icons works

Web wallpapers can't start programs, so `tools/launcher.py` runs a tiny HTTP server on
`127.0.0.1:47823` (not reachable from other machines). It only opens items that are on
your desktop, and only for requests carrying a random token made at install time.

## Uninstall

- Lively: pick another wallpaper and remove "Fluid Desktop" / "The Hill + Billboards" from the library
- `Unregister-ScheduledTask 'Fluid Desktop Launcher'`
- Right-click desktop → View → Show desktop icons

## Credits

Fluid simulation by [PavelDoGreat](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation),
Lively port by [rocksdanister](https://github.com/rocksdanister/WebGL-Fluid-Simulation) (MIT, `LICENSE.txt`).
The Hill by [Yoichi Kobayashi](https://codepen.io/ykob/pen/aBrjaR) (MIT, `hill-billboards/license.txt`).
