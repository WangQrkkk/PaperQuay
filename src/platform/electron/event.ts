export interface Event<T> {
  event: string;
  payload: T;
}

export async function listen<T>(
  eventName: string,
  handler: (event: Event<T>) => void,
): Promise<() => void> {
  if (!window.paperquay?.listen) {
    return () => {};
  }

  return window.paperquay.listen<T>(eventName, handler);
}
