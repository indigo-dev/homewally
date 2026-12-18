# HomeWally · Windows WebView2 Host (x64 & ARM64)

Das Web-Bundle wird im Projektstamm mit `npm run build:windows` erzeugt (`dist/`) und als `wwwroot/` neben der ausführbaren Datei ausgeliefert. Ein normaler Desktop-Browser unter Windows bleibt weiterhin `platform === 'web'`.

## Bauen (x64 & ARM64)

Voraussetzungen: .NET 8 SDK unter Windows 10/11 (Version 2004+) und Microsoft Edge WebView2 Runtime.

```powershell
# 1. Windows-Web-Assets bauen
npm.cmd run build:windows

# 2. x64 oder ARM64 publizieren
dotnet publish windows/HomeWally.Windows/HomeWally.Windows.csproj -c Release -r win-x64 --self-contained false
dotnet publish windows/HomeWally.Windows/HomeWally.Windows.csproj -c Release -r win-arm64 --self-contained false

# 3. dist/ als wwwroot/ in das Publish-Verzeichnis kopieren
```

## Sicherheits- & Funktionsvertrag

- **Virtueller Host:** Die App läuft ausschließlich unter `https://homewally.local/` (ohne Service-Worker-Registrierung und ohne `file://`).
- **Native Bridge (`window.HomeWallyWindows` v1):**
  - `httpRequest`: Akzeptiert ausschließlich `https://`-URLs mit 25 s Timeout und 8 MiB Antwortlimit (für direkte ICS-Kalenderabrufe ohne CORS-Proxy).
  - `saveTextFile`: Öffnet den nativen Windows-Speicherdialog (`SaveFileDialog`) mit Überschreib-Rückfrage.
- **Sync-Vertrag:** `familyHost('windows', false, 'windows', 'https://homewally.local', false)` aktiviert dieselbe optionale Familienverbindung wie PWA und Android (Demo bleibt ausgeschlossen).
- **MSIX-Verteilung:** Vor einer öffentlichen Store- oder MSIX-Freigabe auf echten x64- und ARM64-Geräten Kalenderabruf, Dateidialoge, Backup/Restore, Offline-Betrieb und Familiensynchronisation gegenprüfen (siehe `docs/RELEASE_CHECKLIST.md`).
