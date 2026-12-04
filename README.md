# Manga Hub
A local Windows desktop tracker and chapter reader for manga, manhwa, and manhua — completely self-contained with zero prerequisites.

Ready-to-run Windows installers and portable packages are on the **[latest release](../../releases/latest)** page.

<p align="center">
  <img src="client/public/icon.svg" width="96" height="96" alt="Manga Hub" />
</p>

Manga Hub currently includes:
- **Unified Library & Tracker:** Track reading status, unread chapter counts, and exact scroll position across sources, with recent releases (< 1 week old) highlighted and sorted first.
- **Multi-Source Browse & Search:** Browse latest updates or search across sources from one view with tag, format (`Manhwa`, `Manga`, `Manhua`), status, creator, and minimum-chapter filters that persist when navigating back.
- **English & French Modes:** Switch between English and French in **Preferences** to translate the interface and browse popular French scanlation sites (SushiScan, LelManga, MangaDex VF), while keeping all bookmarked series from both languages in your Library.
- **Built-In Reader:** Vertical long-strip, single-page, and double-page (RTL) modes with keyboard navigation (`←`/`→`, `F` fullscreen, `M` mode cycle, `Esc` return) and local image caching.
- **Windows Installer & Auto-Updates:** Installs cleanly into `%LOCALAPPDATA%\Programs\MangaHub` with Start Menu / Desktop shortcuts, and checks GitHub Releases for one-click in-app updates while keeping your library safe in `%APPDATA%\MangaHub`.

### [Download Latest Release](../../releases/latest)
1. Download **`MangaHub-Setup-v1.2.1.exe`** (recommended Windows installer) or **`MangaHub-v1.2.1-win64.zip`** (portable) from **[Releases](../../releases/latest)**.
2. Run the installer and launch **Manga Hub** from your Start Menu or Desktop shortcut — no Node.js install, terminal commands, or extra setup needed.
   *(Note: Windows SmartScreen may show a warning on first launch until the binary is signed with a commercial CA certificate—click **More info → Run anyway**.)*

### Screenshots

**Library** — unread tracking, `NEW` badges for recent releases, and one-click resume:
![Manga Hub Library](docs/screenshots/library.jpg)

**Browse & Search** — multi-source deduplication with persistent format, genre, and chapter-count filters:
![Manga Hub Browse](docs/screenshots/browse.jpg)

**Built-in Reader** — long-strip, single-page, and double-page (RTL) modes with auto-hiding toolbar:
![Manga Hub Reader](docs/screenshots/reader.jpg)

### Building from Source
To build both the portable `.zip` and the signed Windows `.exe` installer locally (requires [Inno Setup 6](https://jrsoftware.org/isinfo.php) for the installer):
```powershell
npm install
npm run build:exe
```
To sign with a commercial `.pfx` certificate, set `SIGN_PFX_PATH` and `SIGN_PFX_PASSWORD` before running `npm run build:exe`.

---

## Frequently asked questions

### Where is my library saved?
Everything is stored locally in `%APPDATA%\MangaHub` (`manga.db` for your library and `img-cache/` for cached chapter pages). Because it lives outside the application folder, installing or auto-updating to a newer version preserves your entire library automatically.

### How do automatic updates work?
On startup (or when clicking **Check for updates** in **Preferences**), Manga Hub checks the latest GitHub Release. When a newer version is available, click **Update & Restart** to download the new installer, update the app in place, and relaunch automatically.

### Why does a source say it is blocked by a challenge?
Some scanlation sites enable temporary Cloudflare browser challenges. When that happens, Manga Hub pauses automated requests to that domain for 15 minutes and lets you open the chapter directly in your browser with the **↗** button.

### I found a broken source or bug. Where do I report it?
Open an issue on the **[Issues](../../issues)** tab with the source name and series title.

---

## Code Signing Policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- **Privacy:** Manga Hub does not collect, transmit, or share any personal data or telemetry. All library data, reading progress, and cached images are stored locally on the user's machine.
- **Build & Approval:** Official Windows releases are built directly from this public repository via GitHub Actions and reviewed by the repository maintainer (`Lemincr`) before signing and publication.
