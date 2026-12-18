import { capabilities } from './platform';
import { saveTextFile } from './launcher';
import { hasWindowsBridge, windowsSaveTextFile } from './windowsBridge';

type TextSavePicker = (options: { suggestedName: string; types: { accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle>;

/** Defer serialization until after the picker, preserving user activation and cancellation. */
export async function saveTextDocument(fileName: string, mimeType: string, content: () => string): Promise<boolean> {
  if (capabilities.nativeFilePicker) {
    return saveTextFile(fileName, content(), mimeType);
  }
  if (hasWindowsBridge()) {
    return windowsSaveTextFile(fileName, content(), mimeType);
  }

  const fileWindow = window as Window & { showSaveFilePicker?: TextSavePicker };
  if (typeof fileWindow.showSaveFilePicker === 'function') {
    let handle: FileSystemFileHandle;
    try {
      handle = await fileWindow.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ accept: { [mimeType]: [fileName.slice(fileName.lastIndexOf('.'))] } }],
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      throw error;
    }
    const text = content();
    const stream = await handle.createWritable();
    try {
      await stream.write(text);
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => undefined);
      throw error;
    }
    return true;
  }

  const blob = new Blob([content()], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
