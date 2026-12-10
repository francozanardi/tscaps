import path from 'node:path';

/**
 * Where the browser the server launches itself keeps its profile between
 * sessions: in this machine's cache folder for the person (XDG's on
 * Linux, Library/Caches on macOS, LOCALAPPDATA on Windows), under
 * `tscaps-mcp`. What the page stores there, the Whisper model above all,
 * is then found again by the next session.
 */
export class BrowserProfileFolder {
  constructor(
    private readonly platform: NodeJS.Platform,
    private readonly environment: NodeJS.ProcessEnv,
    private readonly homeFolder: string,
  ) {}

  path(): string {
    return path.join(this.cacheRoot(), 'tscaps-mcp', 'browser-profile');
  }

  private cacheRoot(): string {
    if (this.platform === 'darwin') return path.join(this.homeFolder, 'Library', 'Caches');
    if (this.platform === 'win32') return this.environment['LOCALAPPDATA'] ?? path.join(this.homeFolder, 'AppData', 'Local');
    return this.environment['XDG_CACHE_HOME'] || path.join(this.homeFolder, '.cache');
  }
}
