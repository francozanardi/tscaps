import type { BrowserContext } from '@playwright/test';
import type { BrowserLauncher } from '@mcp/domain/BrowserLauncher';

const VIEWPORT = { width: 1440, height: 900 };

/**
 * Opens the page in Playwright's Chromium: headless where there is no
 * screen (a container, CI), or in a window of its own. The browser is
 * the session's, and closed with it. Playwright drives nothing but the
 * page's opening; every call goes over the page's own channel.
 *
 * With a `profileFolder`, the browser keeps its profile there, so what
 * the page stored (the Whisper model, the person's templates and
 * presets) is there for the next session. One browser at a time can use
 * a profile: while another session holds it, the page opens in a
 * profile of its own that is thrown away, as it does without a folder.
 */
export class PlaywrightBrowserLauncher implements BrowserLauncher {
  readonly description: string;
  private context: BrowserContext | null = null;

  constructor(
    private readonly headless: boolean,
    private readonly executablePath: string | null,
    private readonly profileFolder: string | null,
  ) {
    this.description = headless ? 'a headless browser nobody can see' : 'a browser window of its own';
  }

  /** Opens `url` in a new browser, closing the one opened before: a page that stopped answering is not left running. */
  async open(url: string): Promise<void> {
    await this.close();
    this.context = await this.launch();
    const page = await this.context.newPage();
    page.on('pageerror', (error) => process.stderr.write(`[tscaps-mcp] page error: ${error.message}\n`));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  async close(): Promise<void> {
    const context = this.context;
    this.context = null;
    await context?.close();
    await context?.browser()?.close();
  }

  private async launch(): Promise<BrowserContext> {
    const { chromium } = await import('@playwright/test');
    const options = { headless: this.headless, ...(this.executablePath === null ? {} : { executablePath: this.executablePath }) };
    if (this.profileFolder !== null) {
      try {
        return await chromium.launchPersistentContext(this.profileFolder, { ...options, viewport: VIEWPORT });
      } catch (error) {
        const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
        process.stderr.write(`[tscaps-mcp] could not open the browser profile at ${this.profileFolder} (${reason}); this session's page keeps nothing it stores\n`);
      }
    }
    const browser = await chromium.launch(options);
    return browser.newContext({ viewport: VIEWPORT });
  }
}
