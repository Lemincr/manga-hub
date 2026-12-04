import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const rawVersion = (process.env.RELEASE_TAG || pkg.version || '1.1.0').replace(/^v/i, '');
const versionTag = `v${rawVersion}`;

const cscCandidates = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
];
const csc = cscCandidates.find((p) => fs.existsSync(p));
if (!csc) {
  throw new Error('Could not find Windows .NET csc.exe compiler.');
}

/**
 * Sign a Windows PE binary (.exe) with Authenticode SHA-256.
 * - If SIGN_PFX_PATH (+ optional SIGN_PFX_PASSWORD) is set, signs with that commercial/CA certificate
 *   and timestamps via DigiCert RFC3161 server (trusted by Windows SmartScreen).
 * - Otherwise signs with the local self-signed 'CN=Manga Hub' code-signing certificate.
 */
function signBinary(exePath) {
  const escapedPath = exePath.replace(/'/g, "''");
  const pfxPath = process.env.SIGN_PFX_PATH || '';
  const pfxPass = process.env.SIGN_PFX_PASSWORD || '';
  const timestampUrl = process.env.SIGN_TIMESTAMP_URL || 'http://timestamp.digicert.com';

  const signScript = pfxPath
    ? `
$ErrorActionPreference = 'Stop'
$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2('${pfxPath.replace(/'/g, "''")}', '${pfxPass.replace(/'/g, "''")}')
$sig = Set-AuthenticodeSignature -FilePath '${escapedPath}' -Certificate $cert -HashAlgorithm SHA256 -TimestampServer '${timestampUrl.replace(/'/g, "''")}'
Write-Host ("Authenticode (CA PFX): " + $sig.Status + " (" + $cert.Thumbprint + ")")
`
    : `
$ErrorActionPreference = 'Stop'
$cert = Get-ChildItem -Path 'Cert:\\CurrentUser\\My' -ErrorAction SilentlyContinue | Where-Object { $_.Subject -eq 'CN=Manga Hub' -and $_.HasPrivateKey } | Select-Object -First 1
if (-not $cert) {
  $cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=Manga Hub' -CertStoreLocation 'Cert:\\CurrentUser\\My' -NotAfter (Get-Date).AddYears(5)
}
$sig = Set-AuthenticodeSignature -FilePath '${escapedPath}' -Certificate $cert -HashAlgorithm SHA256
Write-Host ("Authenticode (local): " + $sig.Status + " (" + $cert.Thumbprint + ")")
`;
  // Delete inherited PSModulePath so Windows PowerShell 5.1 doesn't choke on pwsh 7 modules in GitHub Actions
  const cleanEnv = { ...process.env };
  delete cleanEnv.PSModulePath;
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', signScript], {
    stdio: 'inherit',
    env: cleanEnv,
  });
}

// 1) Generate multi-resolution icon.ico and crisp taskbar PNGs
const genExe = path.join(root, 'desktop', 'gen-icon.exe');
const genCs = path.join(root, 'desktop', 'GenerateIcon.cs');
const publicDir = path.join(root, 'client', 'public');
const outIco = path.join(root, 'desktop', 'icon.ico');
const publicIco = path.join(publicDir, 'favicon.ico');

execFileSync(csc, ['/nologo', '/optimize+', `/out:${genExe}`, '/r:System.dll', '/r:System.Drawing.dll', genCs], {
  stdio: 'inherit',
});
execFileSync(genExe, [publicDir, outIco], { stdio: 'inherit' });
fs.copyFileSync(outIco, publicIco);
fs.rmSync(genExe, { force: true });
console.log(`Generated crisp icon assets → ${outIco} + PNGs in ${publicDir}`);

// 1b) Build frontend client (after icon generation so updated PNGs & manifest are copied to client/dist)
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
if (fs.existsSync(viteBin)) {
  execFileSync(process.execPath, [viteBin, 'build', path.join(root, 'client')], { stdio: 'inherit' });
} else {
  execFileSync('npx', ['vite', 'build', 'client'], { cwd: root, stdio: 'inherit', shell: true });
}

// 2) Bundle backend into a self-contained ESM file (zero node_modules required at runtime)
const distDir = path.join(root, 'dist');
const serverBundle = path.join(distDir, 'server.mjs');
fs.mkdirSync(distDir, { recursive: true });
const esbuildBin = path.join(root, 'node_modules', 'esbuild', 'bin', 'esbuild');
const esbuildArgs = [
  path.join(root, 'server', 'index.ts'),
  '--bundle',
  '--minify',
  '--platform=node',
  '--target=node22',
  '--format=esm',
  '--banner:js=import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  `--outfile=${serverBundle}`,
];
if (fs.existsSync(esbuildBin)) {
  execFileSync(process.execPath, [esbuildBin, ...esbuildArgs], { stdio: 'inherit' });
} else {
  execFileSync('npx', ['esbuild', ...esbuildArgs], { stdio: 'inherit', shell: true });
}
console.log(`Bundled standalone server → ${serverBundle}`);

// 3) Compile MangaHub.exe with embedded win32icon and manifest
const outExe = path.join(root, 'MangaHub.exe');
const buildExe = path.join(distDir, 'MangaHub.exe');
const srcCs = path.join(root, 'desktop', 'MangaHubLauncher.cs');
const manifest = path.join(root, 'desktop', 'app.manifest');

execFileSync(
  csc,
  [
    '/nologo',
    '/target:winexe',
    '/optimize+',
    `/win32icon:${outIco}`,
    `/win32manifest:${manifest}`,
    `/out:${buildExe}`,
    '/r:System.dll',
    '/r:System.Drawing.dll',
    '/r:System.Net.Http.dll',
    '/r:System.Windows.Forms.dll',
    srcCs,
  ],
  { stdio: 'inherit' },
);

// 4) Sign MangaHub.exe
signBinary(buildExe);

try {
  fs.copyFileSync(buildExe, outExe);
  console.log(`Built & signed desktop executable → ${outExe}`);
} catch {
  console.log(`Note: ${outExe} is currently running; signed binary saved at ${buildExe}`);
}

// 5) Assemble portable self-contained zip (includes bundled runtime\node.exe so users need zero prerequisites)
const releaseRoot = path.join(root, 'release');
const stageDir = path.join(releaseRoot, 'MangaHub');
const zipPath = path.join(releaseRoot, `MangaHub-${versionTag}-win64.zip`);
fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(path.join(stageDir, 'dist'), { recursive: true });
fs.mkdirSync(path.join(stageDir, 'client'), { recursive: true });
fs.mkdirSync(path.join(stageDir, 'runtime'), { recursive: true });

fs.copyFileSync(buildExe, path.join(stageDir, 'MangaHub.exe'));
fs.copyFileSync(serverBundle, path.join(stageDir, 'dist', 'server.mjs'));
fs.copyFileSync(process.execPath, path.join(stageDir, 'runtime', 'node.exe'));
fs.cpSync(path.join(root, 'client', 'dist'), path.join(stageDir, 'client', 'dist'), { recursive: true });
if (fs.existsSync(path.join(root, 'README.md'))) fs.copyFileSync(path.join(root, 'README.md'), path.join(stageDir, 'README.md'));
if (fs.existsSync(path.join(root, 'LICENSE'))) fs.copyFileSync(path.join(root, 'LICENSE'), path.join(stageDir, 'LICENSE'));

execFileSync(
  'powershell',
  [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${zipPath}' -Force`,
  ],
  { stdio: 'inherit' },
);
console.log(`Packaged self-contained portable release → ${zipPath}`);

// 6) Build & sign Windows Installer (.exe) via Inno Setup 6 if installed
const isccCandidates = [
  path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Inno Setup 6', 'ISCC.exe'),
  'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
  'C:\\Program Files\\Inno Setup 6\\ISCC.exe',
];
const iscc = isccCandidates.find((p) => p && fs.existsSync(p));
const issFile = path.join(root, 'desktop', 'MangaHub.iss');
if (iscc && fs.existsSync(issFile)) {
  execFileSync(iscc, [`/DAppVersion=${rawVersion}`, issFile], { stdio: 'inherit' });
  const setupExe = path.join(releaseRoot, `MangaHub-Setup-${versionTag}.exe`);
  if (fs.existsSync(setupExe)) {
    signBinary(setupExe);
    console.log(`Built & signed Windows installer → ${setupExe}`);
  }
} else {
  console.log('Inno Setup (ISCC.exe) not found; skipped .exe installer build.');
}
