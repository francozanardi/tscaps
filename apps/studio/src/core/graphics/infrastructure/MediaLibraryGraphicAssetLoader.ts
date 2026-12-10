import type { GraphicAsset } from '@core/graphics/domain/GraphicAsset';
import type { GraphicAssetKind, GraphicAssetReference } from '@core/graphics/domain/GraphicAssetReference';
import type { GraphicAssetLoader } from '@core/graphics/domain/GraphicAssetLoader';
import type { GraphicClipOpener } from '@core/graphics/domain/GraphicClipOpener';
import type { GraphicMessage } from '@core/graphics/domain/GraphicMessage';
import type { OpenedGraphicAssets } from '@core/graphics/domain/OpenedGraphicAssets';
import type { MediaAssetBytesRepository } from '@core/media/domain/MediaAssetBytesRepository';

/** One file read as its kind, with what lets go of what it holds; or why it was left out. */
type ReadAsset =
  | { readonly asset: GraphicAsset; readonly close: () => void }
  | { readonly message: GraphicMessage };

/**
 * A graphic's files read from the project's media, each from the file as
 * it was added: a picture decoded, a clip opened by `clips`, the other
 * kinds read as text or bytes. All are read at once, and handed in the
 * order named.
 */
export class MediaLibraryGraphicAssetLoader implements GraphicAssetLoader {
  constructor(
    private readonly bytes: MediaAssetBytesRepository,
    private readonly clips: GraphicClipOpener,
  ) {}

  async open(references: Readonly<Record<string, GraphicAssetReference>>): Promise<OpenedGraphicAssets> {
    const named = Object.entries(references);
    const read = await Promise.all(named.map(([name, reference]) => this.readOne(name, reference)));
    const assets: Record<string, GraphicAsset> = {};
    const messages: GraphicMessage[] = [];
    const closers: Array<() => void> = [];
    read.forEach((result, index) => {
      if ('message' in result) {
        messages.push(result.message);
        return;
      }
      assets[named[index]![0]] = result.asset;
      closers.push(result.close);
    });
    let closed = false;
    return {
      assets,
      messages,
      close: () => {
        if (closed) return;
        closed = true;
        for (const close of closers) close();
      },
    };
  }

  private async readOne(name: string, reference: GraphicAssetReference): Promise<ReadAsset> {
    try {
      const file = await this.bytes.load(reference.mediaId, 'original');
      if (file === null) return { message: { level: 'warn', text: `The file '${name}' is not in the project, so the graphic was handed none under that name.` } };
      return await this.readAs(reference.kind, file);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return { message: { level: 'warn', text: `The file '${name}' could not be read as a ${reference.kind}, so the graphic was handed none under that name: ${reason}` } };
    }
  }

  private async readAs(kind: GraphicAssetKind, file: Blob): Promise<ReadAsset> {
    switch (kind) {
      case 'picture': {
        const picture = await createImageBitmap(file);
        return { asset: { kind, picture }, close: () => picture.close() };
      }
      case 'clip': {
        const clip = await this.clips.open(file);
        return { asset: { kind, clip }, close: () => clip.close() };
      }
      case 'bytes':
        return { asset: { kind, bytes: await file.arrayBuffer() }, close: () => undefined };
      case 'json':
      case 'text':
      case 'script':
        return { asset: { kind, text: await file.text() }, close: () => undefined };
    }
  }
}
