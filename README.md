# Fluid Desktop

A [Lively Wallpaper](https://github.com/rocksdanister/lively) build of the **Fluids** WebGL
wallpaper where your **desktop icons live inside the fluid**:

- swirls, mouse movement and music push the icons around like debris in a current
- moving icons stir the fluid with a trail in their own colour
- grab and throw icons: they bump into each other and drift back home
- double-click an icon to open it (with a colour burst); click empty space to splash
- new or deleted desktop files appear and disappear on their own

Branches:
- `icon-flow`: Fluid Desktop (this)
- `main`: the plain Fluids wallpaper, unmodified

## Install (Windows 10/11)

1. Download this repo (Code → Download ZIP) and unzip it somewhere permanent, e.g. `Documents\fluid-desktop`.
2. Open PowerShell in that folder and run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```

   It installs Lively Wallpaper and Python if you don't have them, exports your desktop icons,
   starts the small launcher helper, applies the wallpaper, and hides the normal desktop icons.
   Add `-KeepDesktopIcons` to keep them, or `-Monitor 2` for another screen.

Tweak it in Lively: right-click the wallpaper → **Customise** (icon flow strength, icon size,
labels, plus all the usual Fluids settings).

## How opening icons works

Web wallpapers can't start programs, so `tools/launcher.py` runs a tiny HTTP server on
`127.0.0.1:47823` (not reachable from other machines). It only opens items that are on
your desktop, and only for requests carrying a random token made at install time.

## Uninstall

- Lively: pick another wallpaper and remove "Fluid Desktop" from the library
- `Unregister-ScheduledTask 'Fluid Desktop Launcher'`
- Right-click desktop → View → Show desktop icons

## Credits

Fluid simulation by [PavelDoGreat](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation),
Lively port by [rocksdanister](https://github.com/rocksdanister/WebGL-Fluid-Simulation). MIT licensed, see `LICENSE.txt`.
