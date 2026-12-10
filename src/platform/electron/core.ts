import { invokeBrowserPreviewCommand } from './browserPreviewBridge';

export function isElectronBridgeAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.paperquay?.invoke === 'function';
}

export async function invoke<T = unknown>(
  command: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (isElectronBridgeAvailable()) {
    return window.paperquay!.invoke<T>(command, args);
  }

  if (typeof window !== 'undefined') {
    return invokeBrowserPreviewCommand<T>(command, args);
  }

  throw new Error('PaperQuay Electron bridge is not available');
}
