import type { BackgroundMode } from "../types/studio";
import type { VcamResolution } from "../components/VirtualCamModal";

export type ObsCaptureMode = "window" | "browser";

const RES_DIMENSIONS: Record<VcamResolution, { width: number; height: number }> = {
  "720p": { width: 1280, height: 720 },
  "1080p": { width: 1920, height: 1080 },
  portrait: { width: 1080, height: 1920 },
};

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildChromaFilter(backgroundMode: BackgroundMode) {
  if (backgroundMode !== "chroma-green" && backgroundMode !== "chroma-magenta") {
    return [];
  }
  return [
    {
      prev_ver: 503316480,
      name: "ShellCast Chroma Key",
      uuid: makeUuid(),
      id: "chroma_key_filter_v2",
      versioned_id: "chroma_key_filter_v2",
      settings: {
        key_color_type: backgroundMode === "chroma-magenta" ? "magenta" : "green",
        similarity: 400,
        smoothness: 80,
        spill: 100,
      },
      mixers: 0,
      sync: 0,
      filters: [],
      private_settings: {},
    },
  ];
}

export function downloadObsSceneCollection(opts: {
  mode: ObsCaptureMode;
  vcamUrl: string;
  resolution: VcamResolution;
  backgroundMode: BackgroundMode;
}): void {
  const { width, height } = RES_DIMENSIONS[opts.resolution];
  const sourceUuid = makeUuid();
  const sceneUuid = makeUuid();
  const filters = buildChromaFilter(opts.backgroundMode);

  const sourceEntry =
    opts.mode === "window"
      ? {
          prev_ver: 503316480,
          name: "ShellCast Avatar Feed",
          id: "window_capture",
          uuid: sourceUuid,
          versioned_id: "window_capture",
          settings: {
            window: "ShellCast Virtual Cam:Chrome_WidgetWin_1:chrome.exe",
            priority: 2,
            method: 2,
            cursor: false,
            client_area: true,
          },
          mixers: 0,
          sync: 0,
          filters,
          private_settings: {},
        }
      : {
          prev_ver: 503316480,
          name: "ShellCast Avatar Feed",
          id: "browser_source",
          uuid: sourceUuid,
          versioned_id: "browser_source",
          settings: {
            url: opts.vcamUrl,
            width,
            height,
            fps: 30,
            fps_custom: false,
            reroute_audio: false,
            shutdown: false,
            restart_when_active: false,
            webpage_control_level: 1,
            css: "body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }",
          },
          mixers: 0,
          sync: 0,
          filters,
          private_settings: {},
        };

  const sceneCollection = {
    name: "ShellCast Virtual Cam",
    current_scene: "ShellCast Avatar",
    current_program_scene: "ShellCast Avatar",
    sources: [sourceEntry],
    scene_order: [{ name: "ShellCast Avatar" }],
    scenes: [
      {
        name: "ShellCast Avatar",
        uuid: sceneUuid,
        id: "scene",
        settings: {
          items: [
            {
              name: "ShellCast Avatar Feed",
              source_uuid: sourceUuid,
              visible: true,
              locked: false,
              rot: 0.0,
              pos: { x: 0.0, y: 0.0 },
              scale: { x: 1.0, y: 1.0 },
              align: 5,
              bounds_type: 2,
              bounds_align: 0,
              bounds: { x: width, y: height },
              crop_left: 0,
              crop_top: 0,
              crop_right: 0,
              crop_bottom: 0,
              id: 1,
              group_item_backup: false,
              scale_filter: "disable",
              blend_method: "default",
              blend_type: "normal",
              show_transition: { duration: 0 },
              hide_transition: { duration: 0 },
              private_settings: {},
            },
          ],
        },
        mixers: 0,
        sync: 0,
        filters: [],
        private_settings: {},
      },
    ],
    transition_duration: 300,
    modules: {
      "auto-scene-switcher": { active: false },
    },
  };

  triggerDownload(
    opts.mode === "window"
      ? "ShellCast-Virtual-Cam-Window.json"
      : "ShellCast-Virtual-Cam-Browser.json",
    JSON.stringify(sceneCollection, null, 2),
    "application/json"
  );
}

export function downloadWindowsVcamLauncher(): void {
  const script = [
    "@echo off",
    "setlocal",
    "title ShellCast Virtual Camera Launcher",
    "echo =======================================================",
    "echo   ShellCast Studio - OBS Virtual Camera Launcher",
    "echo =======================================================",
    "echo.",
    "set \"OBS_DIR=C:\\Program Files\\obs-studio\\bin\\64bit\"",
    "if not exist \"%OBS_DIR%\\obs64.exe\" (",
    "  set \"OBS_DIR=C:\\Program Files (x86)\\obs-studio\\bin\\64bit\"",
    ")",
    "if not exist \"%OBS_DIR%\\obs64.exe\" (",
    "  echo [ERROR] OBS Studio was not found in Program Files.",
    "  echo Install free OBS Studio from https://obsproject.com/",
    "  echo so Windows gets the OBS Virtual Camera driver.",
    "  echo.",
    "  pause",
    "  exit /b 1",
    ")",
    "echo Starting OBS Studio with Virtual Camera enabled...",
    "echo Choose \"OBS Virtual Camera\" as your camera in Zoom,",
    "echo Discord, Google Meet, Microsoft Teams, or Slack.",
    "echo.",
    "cd /d \"%OBS_DIR%\"",
    "start \"\" \"obs64.exe\" --collection \"ShellCast Virtual Cam\" --scene \"ShellCast Avatar\" --startvirtualcam",
    "exit /b 0",
    "",
  ].join("\r\n");

  triggerDownload("Start-ShellCast-VirtualCam.bat", script, "application/x-bat");
}
