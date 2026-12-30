import { useEffect, useRef } from 'react';

type BackHandler = () => boolean;

const handlerStack: BackHandler[] = [];

/**
 * 모달·바텀시트·플레이어 등 상위 오버레이가 안드로이드 뒤로가기를 최우선으로 가로채도록 등록한다.
 */
export function registerBackHandler(handler: BackHandler): () => void {
  handlerStack.push(handler);
  return () => {
    const idx = handlerStack.lastIndexOf(handler);
    if (idx !== -1) {
      handlerStack.splice(idx, 1);
    }
  };
}

/**
 * 최상위 등록 핸들러부터 순차 호출해 처리 여부를 반환한다.
 */
export function dispatchBackHandlers(): boolean {
  for (let i = handlerStack.length - 1; i >= 0; i--) {
    if (handlerStack[i]()) {
      return true;
    }
  }
  return false;
}

/**
 * 컴포넌트가 열려 있는 동안 뒤로가기 이벤트를 가로채는 React 훅.
 */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const callbackRef = useRef(onBack);
  callbackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return registerBackHandler(() => {
      callbackRef.current();
      return true;
    });
  }, [active]);
}

declare global {
  interface Window {
    __guHandleBack?: () => 'handled' | 'exit';
  }
}
