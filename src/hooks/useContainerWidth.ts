import { useEffect, useState, type RefObject } from 'react';

export function useContainerWidth(
  ref: RefObject<HTMLElement | null>,
  fallbackWidth = 1280,
): number {
  const [width, setWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth;
    }
    return fallbackWidth;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return undefined;
    }

    const updateWidth = (nextWidth: number) => {
      if (nextWidth > 0) {
        setWidth((current) => (Math.abs(current - nextWidth) >= 2 ? Math.round(nextWidth) : current));
      }
    };

    updateWidth(element.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      const handleWindowResize = () => updateWidth(element.getBoundingClientRect().width);
      window.addEventListener('resize', handleWindowResize);
      return () => window.removeEventListener('resize', handleWindowResize);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateWidth(entry.contentRect.width);
      }
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}
