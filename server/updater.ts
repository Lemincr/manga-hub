import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const APP_VERSION = '1.2.1';
export const GITHUB_REPO = 'Lemincr/manga-hub';

export interface UpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  canAutoInstall: boolean;
  releaseUrl: string;
  releaseNotes: string;
  publishedAt: string | null;
  assetName: string | null;
  assetSize: number | null;
  downloadUrl: string | null;
  checkedAt: string | null;
  installing: boolean;
  progress: number;
  error: string | null;
}

const state: UpdateStatus = {
  currentVersion: APP_VERSION,
  latestVersion: null,
  updateAvailable: false,
  canAutoInstall: false,
  releaseUrl: `https://github.com/${GITHUB_REPO}/releases/latest`,
  releaseNotes: '',
  publishedAt: null,
  assetName: null,
  assetSize: null,
  downloadUrl: null,
  checkedAt: null,
  installing: false,
  progress: 0,
  error: null,
};

let lastCheckMs = 0;
const CHECK_TTL_MS = 15 * 60_000;

function parseSemver(v: string): [number, number, number] {
  const clean = v.trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

export function getUpdateStatus(): UpdateStatus {
  return { ...state };
}

export async function checkForUpdate(force = false): Promise<UpdateStatus> {
  if (!force && lastCheckMs && Date.now() - lastCheckMs < CHECK_TTL_MS && state.checkedAt) {
    return getUpdateStatus();
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      signal: AbortSignal.timeout(12_000),
      headers: {
        'User-Agent': `MangaHub/${APP_VERSION}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub API returned HTTP ${res.status}`);
    }
    const rel = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      body?: string;
      published_at?: string;
      assets?: { name?: string; size?: number; browser_download_url?: string }[];
    };
    const tag = String(rel.tag_name ?? '').trim();
    const latestClean = tag.replace(/^v/i, '') || null;
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const installer = assets.find((a) => /^MangaHub-Setup-.*\.exe$/i.test(a.name ?? ''));
    const fallbackZip = assets.find((a) => /^MangaHub-.*-win64\.zip$/i.test(a.name ?? ''));

    state.latestVersion = latestClean;
    state.updateAvailable = Boolean(latestClean && isNewerVersion(latestClean, APP_VERSION));
    state.canAutoInstall = Boolean(state.updateAvailable && installer?.browser_download_url && process.platform === 'win32');
    state.releaseUrl = rel.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`;
    state.releaseNotes = String(rel.body ?? '').trim();
    state.publishedAt = rel.published_at ?? null;
    state.assetName = installer?.name ?? fallbackZip?.name ?? null;
    state.assetSize = installer?.size ?? fallbackZip?.size ?? null;
    state.downloadUrl = installer?.browser_download_url ?? fallbackZip?.browser_download_url ?? null;
    state.checkedAt = new Date().toISOString();
    state.error = null;
    lastCheckMs = Date.now();
  } catch (e) {
    state.error = (e as Error).message;
    state.checkedAt = new Date().toISOString();
  }
  return getUpdateStatus();
}

export async function downloadAndInstallUpdate(): Promise<UpdateStatus> {
  if (state.installing) return getUpdateStatus();
  await checkForUpdate(true);
  if (!state.updateAvailable || !state.canAutoInstall || !state.downloadUrl || !state.assetName) {
    throw new Error('No automatic installer update is available for this release.');
  }

  const parsedUrl = new URL(state.downloadUrl);
  if (parsedUrl.protocol !== 'https:' || !/(^|\.)github\.com$|(^|\.)githubusercontent\.com$/i.test(parsedUrl.hostname)) {
    throw new Error('Refusing to download update from untrusted host.');
  }

  state.installing = true;
  state.progress = 1;
  state.error = null;

  try {
    const outDir = path.join(os.tmpdir(), 'MangaHub-Update');
    fs.mkdirSync(outDir, { recursive: true });
    const safeName = path.basename(state.assetName);
    const outFile = path.join(outDir, safeName);

    const res = await fetch(state.downloadUrl, {
      signal: AbortSignal.timeout(180_000),
      headers: { 'User-Agent': `MangaHub/${APP_VERSION}` },
    });
    if (!res.ok || !res.body) {
      throw new Error(`Update download failed (HTTP ${res.status})`);
    }

    const totalBytes = Number(res.headers.get('content-length')) || state.assetSize || 0;
    const chunks: Buffer[] = [];
    let received = 0;

    const reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      chunks.push(buf);
      received += buf.length;
      if (totalBytes > 0) {
        state.progress = Math.min(99, Math.max(1, Math.round((received / totalBytes) * 100)));
      }
    }

    const fullBuf = Buffer.concat(chunks);
    if (fullBuf.length < 4096 || fullBuf[0] !== 0x4d || fullBuf[1] !== 0x5a) {
      throw new Error('Downloaded update file is not a valid Windows executable.');
    }
    if (state.assetSize && fullBuf.length !== state.assetSize) {
      throw new Error(`Downloaded size mismatch (${fullBuf.length} vs ${state.assetSize} bytes).`);
    }

    fs.writeFileSync(outFile, fullBuf);
    state.progress = 100;

    // Write a detached PowerShell helper that cleanly closes MangaHub.exe, its app window,
    // and its bundled node.exe so Inno Setup has zero file/mutex locks, then runs the silent
    // installer (which automatically relaunches the updated MangaHub.exe).
    const escapedInstaller = outFile.replace(/'/g, "''");
    const helperPath = path.join(outDir, 'apply-update.ps1');
    const helperScript = [
      'Start-Sleep -Milliseconds 900',
      "Get-Process -Name 'MangaHub' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue",
      'Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {',
      "  $_.CommandLine -like '*MangaHub\\desktop-profile*' -or $_.ExecutablePath -like '*\\MangaHub\\runtime\\node.exe'",
      '} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }',
      'Start-Sleep -Milliseconds 1000',
      `Start-Process -FilePath '${escapedInstaller}' -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS /SP-'`,
    ].join('\r\n');
    fs.writeFileSync(helperPath, helperScript, 'utf8');

    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', helperPath],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      },
    );
    child.unref();

    // Give the HTTP response a moment to flush before exiting the backend
    setTimeout(() => {
      process.exit(0);
    }, 600);

    return getUpdateStatus();
  } catch (e) {
    state.installing = false;
    state.progress = 0;
    state.error = (e as Error).message;
    throw e;
  }
}
