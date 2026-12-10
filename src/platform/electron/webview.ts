interface DragDropEventPayload {
  type: 'enter' | 'over' | 'leave' | 'drop';
  paths: string[];
}

export function getCurrentWebview() {
  return {
    async onDragDropEvent(handler: (event: { payload: DragDropEventPayload }) => void) {
      if (!window.paperquay?.onFileDrop) {
        return () => {};
      }

      return window.paperquay.onFileDrop((payload) => handler({ payload }));
    },
  };
}
