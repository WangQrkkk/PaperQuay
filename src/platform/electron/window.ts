const fallbackWindow = {
  async minimize() {},
  async toggleMaximize() {},
  async close() {},
};

export function getCurrentWindow() {
  return window.paperquay?.window ?? fallbackWindow;
}
