import { lazy, Suspense, useEffect, useState } from 'react';
import type { Exercise } from '../../types/workout';

const LazyModelViewer3D = lazy(() =>
  import('./ModelViewer3D').then((m) => ({ default: m.ModelViewer3D })),
);

interface HybridPostureViewerProps {
  exercise: Exercise;
  compact?: boolean;
}

const glbCache = new Map<string, boolean>();

/**
 * 360° 회전 가능한 리지드 FK 3D 자세 뷰어 (관절 길이 100% 고정).
 * public/models/{exerciseId}.glb 파일이 존재하면 자동으로 외부 리깅 모델로 오버라이드한다.
 */
export function HybridPostureViewer({ exercise, compact = false }: HybridPostureViewerProps) {
  const glbUrl = `/models/${exercise.id}.glb`;
  const [hasExternalGlb, setHasExternalGlb] = useState<boolean>(
    () => glbCache.get(glbUrl) ?? false,
  );

  useEffect(() => {
    let active = true;
    const cached = glbCache.get(glbUrl);
    if (cached !== undefined) {
      setHasExternalGlb(cached);
      return;
    }

    fetch(glbUrl, { method: 'HEAD' })
      .then((res) => {
        if (!active) return;
        const ct = res.headers.get('content-type') || '';
        const valid = res.ok && !ct.includes('text/html');
        glbCache.set(glbUrl, valid);
        setHasExternalGlb(valid);
      })
      .catch(() => {
        if (!active) return;
        glbCache.set(glbUrl, false);
        setHasExternalGlb(false);
      });

    return () => {
      active = false;
    };
  }, [glbUrl]);

  return (
    <Suspense
      fallback={
        <div
          className={`w-full rounded-3xl border border-slate-800 bg-[#0b1120] flex items-center justify-center text-xs text-emerald-300 ${
            compact ? 'h-64 sm:h-72' : 'h-80 sm:h-96'
          }`}
        >
          3D 뷰어 로딩 중...
        </div>
      }
    >
      <LazyModelViewer3D
        exercise={exercise}
        compact={compact}
        externalGlbUrl={hasExternalGlb ? glbUrl : undefined}
      />
    </Suspense>
  );
}
