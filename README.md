<div align="center">

# 🌊 Fluid Desktop

**Your desktop icons, living inside a liquid.** Live wallpapers for Windows 10/11.

[**⬇ Download v1.1**](https://github.com/zombodotcom/fluid-desktop/releases/latest) · [🎬 Full demo video](https://github.com/zombodotcom/fluid-desktop/releases/download/v1.1/fluid-desktop-demo.mp4)

<img src="docs/fluid-desktop.gif" width="100%" alt="Desktop icons drifting in a glowing fluid">

</div>

---

## 🌊 Fluid Desktop
<img src="docs/fluids-swirl.gif" width="48%" align="right" alt="Fluid swirling across the desktop">

- Swirls, mouse movement and music **push your icons around** like debris in a current.
- Moving icons stir the fluid with a **trail in their own colour**.
- **Grab and throw** icons: they bump into each other and drift back home.
- **Double-click** an icon to open it. Click empty space to splash.

<br clear="right">

## 🎱 Desktop Pool
<img src="docs/pool.gif" width="100%" alt="Icons racked as pool balls and broken with the cue ball">

Triple-click empty space and **your icons rack up as pool balls**. Drag anywhere to pull back the cue,
release to shoot, sink them in the six pockets. The fluid ripples with every hit. ✕ at the top to go back.

<p>
<img src="docs/pool-aim.png" width="49%" alt="Aiming the cue">
<img src="docs/pool-break.png" width="49%" alt="After the break">
</p>

## ⛰ The Hill + Billboards
<img src="docs/hill-billboards.gif" width="100%" alt="Billboards riding along the shader-generated hill">

The shader-generated hill with **roadside billboards** riding along the terrain: your desktop items
(double-click one to open it), what's playing on Spotify, and silly ads.
Turn them off in Customise for the clean hill:

<img src="docs/the-hill.gif" width="100%" alt="The plain hill with clock">

## Install

1. Download the latest release (**Source code (zip)**) and unzip it somewhere permanent, e.g. `Documents\fluid-desktop`.
2. Open PowerShell in that folder and run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```

   It installs Lively Wallpaper and Python if you don't have them, exports your desktop icons,
   starts the small helper, and adds **both** wallpapers to Lively's list.
   Add `-Wallpaper hill` to start with the hill, or `-Monitor 2` for another screen.

   It also asks if you want an **offline library** ([Kiwix](https://kiwix.org): Wikipedia, how-tos,
   books and more that work with no internet). Skip the question with `-NoQuestions`, or say yes up front with `-OfflineLibrary`.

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
