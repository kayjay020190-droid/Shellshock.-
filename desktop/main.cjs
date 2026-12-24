const { app, BrowserWindow, Menu, dialog, session } = require("electron");
const { execFile } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const DIST_DIR = path.join(__dirname, "app-dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".obj": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function startOfflineServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      if (urlPath.startsWith("/api/")) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: "Offline desktop build: connect to internet or run the studio server for AI generation.",
          })
        );
        return;
      }

      const relPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      let filePath = path.resolve(DIST_DIR, relPath);
      if (!filePath.startsWith(DIST_DIR + path.sep) && filePath !== DIST_DIR) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, "index.html");
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

let serverHandle = null;
let mainWindow = null;
let vcamWindow = null;

function createWindow(port, query = "") {
  const win = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#0B0E14",
    icon: path.join(__dirname, "icon.png"),
    title: "ShellCast Studio",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadURL(`http://127.0.0.1:${port}/${query}`);
  return win;
}

function openVirtualCamWindow(port, res = "720p", bg = "studio") {
  const dims =
    res === "1080p"
      ? { width: 1280, height: 720, queryRes: "1080p" }
      : res === "portrait"
      ? { width: 540, height: 960, queryRes: "portrait" }
      : { width: 1280, height: 720, queryRes: "720p" };

  if (vcamWindow && !vcamWindow.isDestroyed()) {
    vcamWindow.close();
  }

  vcamWindow = new BrowserWindow({
    width: dims.width,
    height: dims.height,
    useContentSize: true,
    autoHideMenuBar: true,
    backgroundColor: "#0B0E14",
    icon: path.join(__dirname, "icon.png"),
    title: "ShellCast Virtual Cam",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  vcamWindow.setMenuBarVisibility(false);
  vcamWindow.loadURL(
    `http://127.0.0.1:${port}/?vcam=1&cam=1&res=${encodeURIComponent(dims.queryRes)}&bg=${encodeURIComponent(bg)}`
  );
  vcamWindow.on("closed", () => {
    vcamWindow = null;
  });
}

function launchObsVirtualCam() {
  const candidates = [
    "C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe",
    "C:\\Program Files (x86)\\obs-studio\\bin\\64bit\\obs64.exe",
  ];
  const obsExe = candidates.find((p) => fs.existsSync(p));
  if (!obsExe) {
    dialog.showMessageBox({
      type: "info",
      title: "OBS Studio Not Found",
      message: "Install free OBS Studio to add a Windows Virtual Camera driver.",
      detail:
        "Download OBS Studio from https://obsproject.com/. After installing, open ShellCast's Virtual Cam modal, download the OBS Scene (.json), import it in OBS, and click Start Virtual Camera.",
    });
    return;
  }
  const cwd = path.dirname(obsExe);
  execFile(
    obsExe,
    ["--collection", "ShellCast Virtual Cam", "--scene", "ShellCast Avatar", "--startvirtualcam"],
    { cwd },
    (err) => {
      if (err) {
        dialog.showErrorBox("Could Not Start OBS Virtual Camera", String(err.message || err));
      }
    }
  );
}

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = permission === "media" || permission === "display-capture" || permission === "fullscreen";
    callback(allowed);
  });

  const started = await startOfflineServer();
  serverHandle = started.server;
  mainWindow = createWindow(started.port);

  const menu = Menu.buildFromTemplate([
    {
      label: "ShellCast",
      submenu: [
        {
          label: "Open Studio",
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.loadURL(`http://127.0.0.1:${started.port}/`);
            }
          },
        },
        { type: "separator" },
        {
          label: "Virtual Cam Window (720p 16:9)",
          click: () => openVirtualCamWindow(started.port, "720p", "studio"),
        },
        {
          label: "Virtual Cam Window (1080p 16:9)",
          click: () => openVirtualCamWindow(started.port, "1080p", "studio"),
        },
        {
          label: "Virtual Cam Window (9:16 Portrait)",
          click: () => openVirtualCamWindow(started.port, "portrait", "studio"),
        },
        {
          label: "Virtual Cam Window (Green Screen)",
          click: () => openVirtualCamWindow(started.port, "720p", "chroma-green"),
        },
        {
          label: "Start OBS Virtual Camera",
          click: () => launchObsVirtualCam(),
        },
        { type: "separator" },
        { role: "reload" },
        { role: "togglefullscreen" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow(started.port);
    }
  });
});

app.on("window-all-closed", () => {
  if (serverHandle) {
    serverHandle.close();
    serverHandle = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});
