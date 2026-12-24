# ShellCast Studio — Offline Windows Installer (.exe)

This folder contains everything needed to compile **ShellCast-Studio-Setup.exe**, a standalone Windows installer that embeds the full app and MediaPipe face-tracking WASM locally so it runs offline.

## Option 1: One-Click Build on Windows
1. Install **Node.js LTS** (https://nodejs.org/) on your Windows PC.
2. Open the project folder and double-click `desktop\build-windows.bat`.
3. When it finishes, your offline installer will be saved to:
   ```
   desktop\release\ShellCast-Studio-Setup.exe
   ```
4. Share or double-click `ShellCast-Studio-Setup.exe` on any Windows 10/11 PC — no browser or Node.js required after installation.

## Option 2: Automated Cloud Build (GitHub Actions)
Push this repository to GitHub, open the **Actions** tab, select **Build Windows Offline Installer (.exe)**, and click **Run workflow**. When finished, download **ShellCast-Studio-Setup-exe** from the workflow artifacts.

## What Works 100% Offline
- Live webcam face mapping & local MediaPipe WASM tracking
- Built-in 3D avatars (Warrior, Bat, Peanut, Dog, Cat, Saiyan, Frost, Tactical, Driver) and SVG rigs
- Microphone capture, gain/mute, Voice FX, soundboard, and `.webm` / `.png` recording
- Saved local avatars, `.glb`/`.obj`/`.svg`/`.zip` avatar bundle import & export
- Virtual Camera output windows (`ShellCast -> Virtual Cam Window (720p / 1080p / 9:16 / Green Screen)`), presets, macros, custom props, and watermark overlay

## Use as a Camera Input in Zoom, Discord, Meet, Teams, or Twitch
Windows requires a signed virtual camera driver to appear inside another app's Camera dropdown. The easiest free driver is **OBS Studio's built-in Virtual Camera**:
1. Install free **OBS Studio** from https://obsproject.com/ (one-time setup).
2. In ShellCast, open **Virtual Cam**, click **Download OBS Scene (.json)**, and import it in OBS under **Scene Collection -> Import**.
3. Open **ShellCast -> Virtual Cam Window** (or click **Enter Clean Camera Stage** in your browser).
4. In OBS (or via **ShellCast -> Start OBS Virtual Camera** / `Start-ShellCast-VirtualCam.bat`), click **Start Virtual Camera**.
5. Pick **OBS Virtual Camera** as your camera input in Zoom, Discord, Google Meet, Microsoft Teams, or Slack.

## What Still Needs Internet
- AI WebGL model generation (Gemini API)
- Google Sign-In & Firebase cloud avatar/preset sync
- Community shared avatar gallery and Stripe checkout
