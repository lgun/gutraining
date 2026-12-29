/**
 * Storage 추상화 계층
 * 현재는 localStorage를 기본 저장소로 사용하며,
 * 추후 @capacitor/preferences 또는 IndexedDB로 손쉽게 교체할 수 있도록 인터페이스를 분리한다.
 */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class WebLocalStorageAdapter implements StorageAdapter {
  getItem(key: string): string | null {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(key, value);
    } catch {
      // 저장 공간 제한 등 예외 시 앱 크래시 방지
    }
  }

  removeItem(key: string): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
}

export const appStorage: StorageAdapter = new WebLocalStorageAdapter();

export function readJsonStorage<T>(key: string, fallback: T): T {
  const raw = appStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage<T>(key: string, data: T): void {
  appStorage.setItem(key, JSON.stringify(data));
}
