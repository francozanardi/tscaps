import type { OutputFormat } from '@tscaps/engine';
import type { FileSaveDialog, FileSaveDialogOutcome } from '@core/export/domain/FileSaveDialog';

// lib.dom in our TypeScript version does not declare showSaveFilePicker.
interface SaveFileHandle {
  createWritable(): Promise<WritableStream<Uint8Array>>;
}

type ShowSaveFilePicker = (options: {
  suggestedName?: string;
  types?: ReadonlyArray<{ description?: string; accept: Record<string, string[]> }>;
}) => Promise<SaveFileHandle>;

/**
 * The File System Access save dialog (`showSaveFilePicker`), which
 * desktop Chromium browsers have. Kept off phones even where they have
 * it: on Android it opens a system screen that sends the tab to the
 * background, where a tab short of memory is often killed.
 */
export class BrowserFileSaveDialog implements FileSaveDialog {

  constructor(private readonly isMobileDevice: boolean) {}

  get available(): boolean {
    return !this.isMobileDevice && this.picker() !== null;
  }

  async save(file: Blob, fileName: string, format: OutputFormat): Promise<FileSaveDialogOutcome> {
    const picker = this.picker();
    if (picker === null) throw new Error('showSaveFilePicker is not available');
    let handle: SaveFileHandle;
    try {
      handle = await picker({ suggestedName: fileName, types: [this.fileType(format)] });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      throw error;
    }
    await file.stream().pipeTo(await handle.createWritable());
    return 'saved';
  }

  private picker(): ShowSaveFilePicker | null {
    if (typeof window === 'undefined') return null;
    const picker = (window as unknown as { showSaveFilePicker?: ShowSaveFilePicker }).showSaveFilePicker;
    return typeof picker === 'function' ? picker.bind(window) : null;
  }

  private fileType(format: OutputFormat): { description: string; accept: Record<string, string[]> } {
    return format === 'webm'
      ? { description: 'WebM video', accept: { 'video/webm': ['.webm'] } }
      : { description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } };
  }
}
