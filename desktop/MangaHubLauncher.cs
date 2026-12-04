using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Manga Hub")]
[assembly: AssemblyDescription("Local desktop tracker and chapter reader for manga, manhwa, and manhua")]
[assembly: AssemblyProduct("Manga Hub")]
[assembly: AssemblyCompany("Manga Hub")]
[assembly: AssemblyVersion("1.2.0.0")]
[assembly: AssemblyFileVersion("1.2.0.0")]

namespace MangaHubDesktop
{
    static class Program
    {
        private static Process serverProc;
        private static volatile bool shuttingDown = false;
        private static readonly object procLock = new object();

        private const int WM_SETICON = 0x0080;
        private const int ICON_SMALL = 0;
        private const int ICON_BIG = 1;
        private const int SM_CXICON = 11;
        private const int SM_CXSMICON = 49;
        private const int SW_MAXIMIZE = 3;

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessage(IntPtr hWnd, int Msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern int GetSystemMetrics(int nIndex);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern uint PrivateExtractIcons(
            string szFileName,
            int nIconIndex,
            int cxIcon,
            int cyIcon,
            IntPtr[] phicon,
            uint[] piconid,
            uint nIcons,
            uint flags
        );

        [DllImport("user32.dll")]
        private static extern bool DestroyIcon(IntPtr hIcon);

        [STAThread]
        static void Main(string[] args)
        {
            // Named mutex lets the Inno Setup installer detect and cleanly close running instances during updates
            using (var appMutex = new Mutex(false, "MangaHubDesktopMutex"))
            {
                RunApp(args);
            }
        }

        static void RunApp(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string appDir = AppDomain.CurrentDomain.BaseDirectory;
            string envDataDir = Environment.GetEnvironmentVariable("DATA_DIR");
            string dataDir = !string.IsNullOrWhiteSpace(envDataDir)
                ? Path.GetFullPath(envDataDir)
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "MangaHub");
            Directory.CreateDirectory(dataDir);
            if (string.IsNullOrWhiteSpace(envDataDir))
            {
                MigrateLegacyData(appDir, dataDir);
            }

            int port = 3001;
            int envPort;
            if (int.TryParse(Environment.GetEnvironmentVariable("PORT"), out envPort) && envPort > 0)
                port = envPort;
            foreach (string a in args)
            {
                int argPort;
                if (a.StartsWith("--port=") && int.TryParse(a.Substring(7), out argPort) && argPort > 0)
                    port = argPort;
            }
            string url = "http://127.0.0.1:" + port;

            if (!IsServerAlive(url))
            {
                string startErr;
                if (!EnsureBackendRunning(appDir, dataDir, port, url, 15000, out startErr))
                {
                    MessageBox.Show(
                        startErr,
                        "Manga Hub — Startup Error",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    KillBackend();
                    return;
                }
            }

            // Background watchdog: automatically restarts the local backend if it stops while the window is open
            var watchdog = new Thread(() =>
            {
                while (!shuttingDown)
                {
                    Thread.Sleep(2000);
                    if (shuttingDown) break;
                    if (!IsServerAlive(url))
                    {
                        string ignored;
                        EnsureBackendRunning(appDir, dataDir, port, url, 8000, out ignored);
                    }
                }
            })
            {
                IsBackground = true,
                Name = "MangaHubBackendWatchdog"
            };
            watchdog.Start();

            Process uiProc = LaunchAppWindow(url, dataDir);
            if (uiProc != null)
            {
                StartTaskbarIconFixer(uiProc);
                try { uiProc.WaitForExit(); } catch { }
            }
            else
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
                RunTrayLoop(url, dataDir);
            }

            shuttingDown = true;
            KillBackend();
        }

        static bool EnsureBackendRunning(string appDir, string dataDir, int port, string url, int timeoutMs, out string errorMsg)
        {
            errorMsg = "";
            lock (procLock)
            {
                if (IsServerAlive(url)) return true;
                KillBackend();

                string nodeExe = FindNodeExe(appDir);
                if (nodeExe == null)
                {
                    errorMsg =
                        "The bundled Node.js runtime (runtime\\node.exe) was not found, and Node.js is not installed on this PC.\n\n" +
                        "Please re-run the Manga Hub installer or install Node.js 22.13+ from https://nodejs.org/.";
                    return false;
                }

                string bundlePath = Path.Combine(appDir, "dist", "server.mjs");
                string rootBundlePath = Path.Combine(appDir, "server.mjs");
                string tsxCli = Path.Combine(appDir, "node_modules", "tsx", "dist", "cli.mjs");
                string tsEntry = Path.Combine(appDir, "server", "index.ts");

                string serverArgs;
                if (File.Exists(bundlePath))
                {
                    serverArgs = "\"" + bundlePath + "\"";
                }
                else if (File.Exists(rootBundlePath))
                {
                    serverArgs = "\"" + rootBundlePath + "\"";
                }
                else if (File.Exists(tsxCli) && File.Exists(tsEntry))
                {
                    serverArgs = "\"" + tsxCli + "\" \"" + tsEntry + "\"";
                }
                else
                {
                    errorMsg =
                        "Manga Hub application files were not found next to MangaHub.exe.\n\n" +
                        "Make sure you extracted the entire MangaHub release .zip folder (including dist\\ and client\\) before running MangaHub.exe.";
                    return false;
                }

                string clientDist = Path.Combine(appDir, "client", "dist", "index.html");
                if (!File.Exists(clientDist))
                {
                    errorMsg =
                        "Web interface files (client\\dist) are missing next to MangaHub.exe.\n\n" +
                        "Please re-extract the full MangaHub release .zip folder.";
                    return false;
                }

                serverProc = StartBackend(nodeExe, serverArgs, appDir, dataDir, port);
                if (WaitForServer(url, timeoutMs)) return true;

                string logPath = Path.Combine(dataDir, "server.log");
                string tail = ReadLastLogLines(logPath, 8);
                errorMsg = "Manga Hub backend did not respond on " + url + "." +
                    (string.IsNullOrEmpty(tail) ? "" : "\n\nRecent log (" + logPath + "):\n" + tail);
                return false;
            }
        }

        static void MigrateLegacyData(string appDir, string dataDir)
        {
            try
            {
                string targetDb = Path.Combine(dataDir, "manga.db");
                if (File.Exists(targetDb)) return;

                string legacyDir = Path.Combine(appDir, "data");
                string legacyDb = Path.Combine(legacyDir, "manga.db");
                if (!File.Exists(legacyDb)) return;

                foreach (string name in new[] { "manga.db", "manga.db-wal", "manga.db-shm" })
                {
                    string src = Path.Combine(legacyDir, name);
                    if (File.Exists(src)) File.Copy(src, Path.Combine(dataDir, name), false);
                }

                string legacyImg = Path.Combine(legacyDir, "img-cache");
                if (Directory.Exists(legacyImg))
                {
                    string targetImg = Path.Combine(dataDir, "img-cache");
                    Directory.CreateDirectory(targetImg);
                    foreach (string file in Directory.GetFiles(legacyImg))
                    {
                        string dst = Path.Combine(targetImg, Path.GetFileName(file));
                        if (!File.Exists(dst)) File.Copy(file, dst, false);
                    }
                }
            }
            catch { }
        }

        static string FindNodeExe(string appDir)
        {
            string bundled = Path.Combine(appDir, "runtime", "node.exe");
            if (File.Exists(bundled)) return bundled;

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string dir in pathEnv.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(dir)) continue;
                try
                {
                    string candidate = Path.Combine(dir.Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }
            string[] common = {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"nodejs\node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"nodejs\node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\nodejs\node.exe"),
                Path.Combine(Environment.GetEnvironmentVariable("NVM_SYMLINK") ?? "", "node.exe"),
                Path.Combine(Environment.GetEnvironmentVariable("VOLTA_HOME") ?? "", @"bin\node.exe"),
            };
            foreach (string c in common)
            {
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
            }
            return null;
        }

        static string ReadLastLogLines(string logFile, int count)
        {
            try
            {
                if (!File.Exists(logFile)) return "";
                string[] lines = File.ReadAllLines(logFile);
                int start = Math.Max(0, lines.Length - count);
                return string.Join("\n", lines, start, lines.Length - start);
            }
            catch { return ""; }
        }

        static bool IsServerAlive(string url)
        {
            try
            {
                using (var client = new HttpClient() { Timeout = TimeSpan.FromMilliseconds(900) })
                {
                    var res = client.GetAsync(url + "/api/settings").GetAwaiter().GetResult();
                    return res.IsSuccessStatusCode;
                }
            }
            catch { return false; }
        }

        static bool WaitForServer(string url, int timeoutMs)
        {
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < timeoutMs)
            {
                if (IsServerAlive(url)) return true;
                if (serverProc != null && serverProc.HasExited) return false;
                Thread.Sleep(200);
            }
            return false;
        }

        static Process StartBackend(string nodeExe, string serverArgs, string appDir, string dataDir, int port)
        {
            string logFile = Path.Combine(dataDir, "server.log");
            var psi = new ProcessStartInfo
            {
                FileName = nodeExe,
                Arguments = serverArgs,
                WorkingDirectory = appDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            psi.EnvironmentVariables["DATA_DIR"] = dataDir;
            psi.EnvironmentVariables["PORT"] = port.ToString();
            var proc = new Process { StartInfo = psi, EnableRaisingEvents = true };
            DataReceivedEventHandler writeLog = (s, e) =>
            {
                if (string.IsNullOrEmpty(e.Data)) return;
                try
                {
                    File.AppendAllText(logFile, "[" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "] " + e.Data + Environment.NewLine);
                }
                catch { }
            };
            proc.OutputDataReceived += writeLog;
            proc.ErrorDataReceived += writeLog;
            proc.Start();
            proc.BeginOutputReadLine();
            proc.BeginErrorReadLine();
            return proc;
        }

        static string FindChromiumBrowser()
        {
            string[] regNames = { "msedge.exe", "brave.exe", "chrome.exe" };
            foreach (var name in regNames)
            {
                using (var key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + name))
                {
                    var p = key != null ? key.GetValue(null) as string : null;
                    if (!string.IsNullOrEmpty(p) && File.Exists(p)) return p;
                }
            }
            string[] candidates = {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"BraveSoftware\Brave-Browser\Application\brave.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
            };
            foreach (var c in candidates) if (File.Exists(c)) return c;
            return null;
        }

        static Process LaunchAppWindow(string url, string dataDir)
        {
            string browser = FindChromiumBrowser();
            if (browser == null) return null;
            string profileDir = Path.Combine(dataDir, "desktop-profile");
            Directory.CreateDirectory(profileDir);
            var psi = new ProcessStartInfo
            {
                FileName = browser,
                Arguments = "--app=" + url + " --user-data-dir=\"" + profileDir + "\" --start-maximized --no-first-run --no-default-browser-check",
                UseShellExecute = false,
            };
            return Process.Start(psi);
        }

        /// <summary>
        /// Chromium --app windows upscale a 16x16 favicon for the Windows taskbar icon, making it blurry.
        /// Extract exact native-DPI icons from MangaHub.exe and apply them via WM_SETICON to the app window.
        /// </summary>
        static void StartTaskbarIconFixer(Process uiProc)
        {
            var t = new Thread(() =>
            {
                IntPtr hBig = IntPtr.Zero;
                IntPtr hSmall = IntPtr.Zero;
                try
                {
                    int bigSize = Math.Max(48, GetSystemMetrics(SM_CXICON));
                    int smallSize = Math.Max(24, GetSystemMetrics(SM_CXSMICON));
                    string exePath = Application.ExecutablePath;
                    var bigArr = new IntPtr[1];
                    var smallArr = new IntPtr[1];
                    var ids = new uint[1];
                    if (PrivateExtractIcons(exePath, 0, bigSize, bigSize, bigArr, ids, 1, 0) > 0)
                        hBig = bigArr[0];
                    if (PrivateExtractIcons(exePath, 0, smallSize, smallSize, smallArr, ids, 1, 0) > 0)
                        hSmall = smallArr[0];
                    if (hBig == IntPtr.Zero && hSmall == IntPtr.Zero) return;

                    uint targetPid = (uint)uiProc.Id;
                    bool maximizedOnce = false;
                    // Apply repeatedly during startup & after page load so Chromium's favicon load doesn't overwrite it
                    int[] delaysMs = { 250, 400, 600, 900, 1200, 2000, 3000 };
                    foreach (int d in delaysMs)
                    {
                        Thread.Sleep(d);
                        if (shuttingDown || uiProc.HasExited) return;
                        if (ApplyIconToAppWindows(targetPid, hBig, hSmall, !maximizedOnce))
                        {
                            maximizedOnce = true;
                        }
                    }
                    // Keep checking periodically in case navigation triggers a favicon refresh
                    while (!shuttingDown && !uiProc.HasExited)
                    {
                        Thread.Sleep(3000);
                        if (shuttingDown || uiProc.HasExited) break;
                        ApplyIconToAppWindows(targetPid, hBig, hSmall, false);
                    }
                }
                catch { }
                finally
                {
                    if (hBig != IntPtr.Zero) DestroyIcon(hBig);
                    if (hSmall != IntPtr.Zero) DestroyIcon(hSmall);
                }
            })
            {
                IsBackground = true,
                Name = "MangaHubTaskbarIconFixer"
            };
            t.Start();
        }

        static bool ApplyIconToAppWindows(uint targetPid, IntPtr hBig, IntPtr hSmall, bool maximize)
        {
            bool found = false;
            EnumWindows((hWnd, lParam) =>
            {
                if (!IsWindowVisible(hWnd)) return true;
                uint pid;
                GetWindowThreadProcessId(hWnd, out pid);
                var sb = new StringBuilder(256);
                GetWindowText(hWnd, sb, sb.Capacity);
                string title = sb.ToString();
                if (pid == targetPid || title.IndexOf("Manga Hub", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    found = true;
                    if (maximize) ShowWindow(hWnd, SW_MAXIMIZE);
                    if (hBig != IntPtr.Zero) SendMessage(hWnd, WM_SETICON, (IntPtr)ICON_BIG, hBig);
                    if (hSmall != IntPtr.Zero) SendMessage(hWnd, WM_SETICON, (IntPtr)ICON_SMALL, hSmall);
                }
                return true;
            }, IntPtr.Zero);
            return found;
        }

        static void RunTrayLoop(string url, string dataDir)
        {
            using (var tray = new NotifyIcon())
            {
                try
                {
                    tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? System.Drawing.SystemIcons.Application;
                }
                catch
                {
                    tray.Icon = System.Drawing.SystemIcons.Application;
                }
                tray.Text = "Manga Hub (" + url + ")";
                tray.Visible = true;
                var menu = new ContextMenuStrip();
                menu.Items.Add("Open Manga Hub", null, (s, e) => Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }));
                menu.Items.Add("Open Data Folder", null, (s, e) => Process.Start(new ProcessStartInfo(dataDir) { UseShellExecute = true }));
                menu.Items.Add(new ToolStripSeparator());
                menu.Items.Add("Quit Manga Hub", null, (s, e) => Application.Exit());
                tray.ContextMenuStrip = menu;
                Application.Run();
            }
        }

        static void KillBackend()
        {
            try
            {
                if (serverProc != null && !serverProc.HasExited)
                {
                    serverProc.Kill();
                    serverProc.WaitForExit(2000);
                }
            }
            catch { }
        }
    }
}
