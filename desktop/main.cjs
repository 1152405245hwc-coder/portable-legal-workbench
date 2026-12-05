const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const APP_TITLE = "可平移法务台";
const startedAt = Date.now();

let mainWindow = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
}

app.setName(APP_TITLE);

function repoRoot() {
  return path.join(__dirname, "..");
}

function workbenchRoot() {
  if (app.isPackaged) return path.join(process.resourcesPath, "workbench");
  return repoRoot();
}

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function loadEnvFiles() {
  const roots = [repoRoot(), workbenchRoot()];
  if (app.isPackaged) roots.push(path.dirname(process.execPath));
  for (const root of roots) {
    loadEnvFile(path.join(root, ".env"));
    loadEnvFile(path.join(root, ".env.local"));
  }
}

function engine() {
  return require("./dist/engine.cjs");
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: APP_TITLE,
    backgroundColor: "#FAF7F2",
    autoHideMenuBar: true,
    show: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = window;
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("file:")) return;
    event.preventDefault();
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
  });
  window.on("closed", () => {
    mainWindow = null;
  });
  window.once("ready-to-show", () => {
    console.log(`window shown in ${Date.now() - startedAt}ms`);
  });
  return window;
}

function installMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "文件",
        submenu: [{ label: "退出", accelerator: "CmdOrCtrl+Q", click: () => app.quit() }],
      },
      {
        label: "帮助",
        submenu: [
          {
            label: "关于",
            click: () => {
              dialog.showMessageBox({
                type: "info",
                title: "关于",
                message: APP_TITLE,
                detail: "本机审查工作台。不构成法律意见。\n署名 1152405245hwc-coder。许可 MIT。",
              });
            },
          },
        ],
      },
    ]),
  );
}

function installIpc() {
  ipcMain.handle("review", (_event, input) => engine().openPack(workbenchRoot(), input ?? {}));
  ipcMain.handle("env-status", () => ({
    hasEnvSecret: Boolean(process.env.ZHIHU_ACCESS_SECRET && process.env.ZHIHU_ACCESS_SECRET.trim()),
  }));
  ipcMain.handle("save-memo", (_event, input) => {
    const review = input?.review;
    if (!review) return { saved: false };
    const format = input.format === "doc" ? "doc" : "md";
    const content = engine().memoFor(review, input.reader || "counsel", format);
    const filters =
      format === "doc"
        ? [{ name: "Word 文档 (.doc)", extensions: ["doc"] }]
        : [{ name: "Markdown (.md)", extensions: ["md"] }];
    const chosen = dialog.showSaveDialogSync(mainWindow ?? undefined, {
      title: format === "doc" ? "导出 Word 审查底稿" : "保存 Markdown 审查底稿",
      defaultPath: input.filename || `审查底稿.${format}`,
      filters,
    });
    if (!chosen) return { saved: false };
    fs.writeFileSync(chosen, content, "utf8");
    return { saved: true, path: chosen };
  });
  ipcMain.handle("save-text", (_event, input) => {
    if (!input?.content) return { saved: false };
    const chosen = dialog.showSaveDialogSync(mainWindow ?? undefined, {
      title: input.title || "导出配置文件",
      defaultPath: input.filename || "fde-seed.yaml",
    });
    if (!chosen) return { saved: false };
    fs.writeFileSync(chosen, input.content, "utf8");
    return { saved: true, path: chosen };
  });
  ipcMain.handle("open-external", (_event, url) => {
    if (typeof url === "string" && /^https?:\/\//.test(url)) return shell.openExternal(url);
    return undefined;
  });
}

app.whenReady().then(() => {
  loadEnvFiles();
  installMenu();
  installIpc();
  const window = createWindow();
  window.loadFile(path.join(__dirname, "..", "dist-web", "index.html"));
});

app.on("window-all-closed", () => app.quit());
