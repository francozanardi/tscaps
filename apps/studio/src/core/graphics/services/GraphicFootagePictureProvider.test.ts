import { describe, expect, it } from 'vitest';
import type { GraphicAssetLoader } from '@core/graphics/domain/GraphicAssetLoader';
import type { GraphicAssetReference } from '@core/graphics/domain/GraphicAssetReference';
import type { GraphicAssets } from '@core/graphics/domain/GraphicAssets';
import type { GraphicMessage } from '@core/graphics/domain/GraphicMessage';
import type { GraphicPlayer } from '@core/graphics/domain/GraphicPlayer';
import type { GraphicPlayerFactory } from '@core/graphics/domain/GraphicPlayerFactory';
import type { GraphicStage } from '@core/graphics/domain/GraphicStage';
import { GraphicFootagePictureProvider } from '@core/graphics/services/GraphicFootagePictureProvider';

/**
 * A graphic opened for the engine is handed the files it names, read
 * afresh for each opening; what kept one out is said with what its code
 * says; and the files are let go with the player, or at once when the
 * graphic never opens.
 */

const STAGE: GraphicStage = { widthPx: 10, heightPx: 10, fps: 30, seed: 1, durationSec: 1, params: {} };
const DOCUMENT = { html: '', css: '', js: '' };
const NAMED: Record<string, GraphicAssetReference> = { notes: { mediaId: 'notes-file', kind: 'text' } };
const HANDED: GraphicAssets = { notes: { kind: 'text', text: 'Hello' } };

/** Hands `HANDED` for every opening, and counts the openings and the closings. */
class CountingLoader implements GraphicAssetLoader {
  opened = 0;
  closed = 0;
  asked: Array<Readonly<Record<string, GraphicAssetReference>>> = [];

  open(references: Readonly<Record<string, GraphicAssetReference>>) {
    this.opened += 1;
    this.asked.push(references);
    return Promise.resolve({
      assets: HANDED,
      messages: [{ level: 'warn' as const, text: "The file 'gone' is not in the project." }],
      close: () => { this.closed += 1; },
    });
  }
}

/** Opens a player that draws nothing, keeping the files it was handed; or refuses to open at all. */
class KeepingPlayers implements GraphicPlayerFactory {
  handed: GraphicAssets[] = [];

  constructor(private readonly refuses: boolean) {}

  open(...args: Parameters<GraphicPlayerFactory['open']>): Promise<GraphicPlayer> {
    if (this.refuses) return Promise.reject(new Error('Never ready'));
    this.handed.push(args[4]);
    return Promise.resolve({
      moments: [],
      frameAt: () => Promise.reject(new Error('Nothing drawn here')),
      frameOf: () => 0,
      textLayout: () => null,
      dispose: () => undefined,
    });
  }
}

function providerOver(players: GraphicPlayerFactory, loader: GraphicAssetLoader, messages: GraphicMessage[]): GraphicFootagePictureProvider {
  return new GraphicFootagePictureProvider(players, loader, DOCUMENT, NAMED, STAGE, (message) => messages.push(message), () => undefined, () => undefined);
}

describe('a graphic handed files, opened for the engine', () => {
  it('reads its files for each opening, hands them to the graphic and lets them go when it closes', async () => {
    const loader = new CountingLoader();
    const players = new KeepingPlayers(false);
    const messages: GraphicMessage[] = [];
    const provider = providerOver(players, loader, messages);

    const first = await provider.open(1);
    const second = await provider.open(0.5);
    first.close();

    expect(loader.asked).toEqual([NAMED, NAMED]);
    expect(players.handed).toEqual([HANDED, HANDED]);
    expect(messages).toEqual([{ level: 'warn', text: "The file 'gone' is not in the project." }, { level: 'warn', text: "The file 'gone' is not in the project." }]);
    expect(loader.closed).toBe(1);
    second.close();
    expect(loader.closed).toBe(2);
  });

  it('lets its files go at once when the graphic never opens', async () => {
    const loader = new CountingLoader();
    const provider = providerOver(new KeepingPlayers(true), loader, []);

    await expect(provider.open(1)).rejects.toThrow('Never ready');
    expect(loader.closed).toBe(1);
  });
});
