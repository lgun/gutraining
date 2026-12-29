import type { MuscleFatigueMap, MuscleGroup } from '../../types/workout';
import { MUSCLE_LABELS } from '../../types/workout';

interface BodyMuscleGraphicProps {
  fatigue: MuscleFatigueMap;
  targetMuscles: MuscleGroup[];
}

/**
 * 전면/후면 인체 실루엣 SVG로 오늘의 타깃 부위(에메랄드)와 회복 필요 부위(앰버/로즈)를
 * 긴 설명 문장 없이 직관적으로 시각화한다.
 */
export function BodyMuscleGraphic({ fatigue, targetMuscles }: BodyMuscleGraphicProps) {
  const colorFor = (m: MuscleGroup) => {
    const f = fatigue[m];
    if (f >= 60) return '#fb7185'; // 고피로 (회복)
    if (f >= 35) return '#fbbf24'; // 회복 중
    if (targetMuscles.includes(m)) return '#10b981'; // 오늘 타깃
    return '#334155'; // 대기
  };

  const opacityFor = (m: MuscleGroup) => {
    const f = fatigue[m];
    if (f >= 35 || targetMuscles.includes(m)) return 0.92;
    return 0.4;
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-slate-950/80 border border-slate-800/80 px-3 py-2.5">
      {/* Front + Back mini anatomical silhouette */}
      <svg viewBox="0 0 132 104" className="w-28 h-20 shrink-0" aria-label="근육 상태 그래픽">
        {/* FRONT FIGURE (left) */}
        <g transform="translate(8, 4)">
          <circle cx="24" cy="9" r="6" fill="#334155" />
          {/* Shoulders */}
          <ellipse cx="14" cy="21" rx="4.5" ry="4" fill={colorFor('shoulders')} opacity={opacityFor('shoulders')} />
          <ellipse cx="34" cy="21" rx="4.5" ry="4" fill={colorFor('shoulders')} opacity={opacityFor('shoulders')} />
          {/* Arms */}
          <rect x="9.5" y="24" width="4.5" height="22" rx="2.2" fill="#1e293b" />
          <rect x="34" y="24" width="4.5" height="22" rx="2.2" fill="#1e293b" />
          {/* Chest */}
          <rect x="16" y="19" width="16" height="10" rx="4" fill={colorFor('chest')} opacity={opacityFor('chest')} />
          {/* Core */}
          <rect x="17.5" y="30.5" width="13" height="15" rx="3.5" fill={colorFor('core')} opacity={opacityFor('core')} />
          {/* Legs (Quads) */}
          <rect x="16" y="48" width="6.5" height="24" rx="3" fill={colorFor('legs')} opacity={opacityFor('legs')} />
          <rect x="25.5" y="48" width="6.5" height="24" rx="3" fill={colorFor('legs')} opacity={opacityFor('legs')} />
          {/* Calves */}
          <rect x="16.8" y="73.5" width="5" height="17" rx="2.5" fill="#1e293b" />
          <rect x="26.2" y="73.5" width="5" height="17" rx="2.5" fill="#1e293b" />
        </g>

        {/* BACK FIGURE (right) */}
        <g transform="translate(74, 4)">
          <circle cx="24" cy="9" r="6" fill="#334155" />
          {/* Shoulders */}
          <ellipse cx="14" cy="21" rx="4.5" ry="4" fill={colorFor('shoulders')} opacity={opacityFor('shoulders')} />
          <ellipse cx="34" cy="21" rx="4.5" ry="4" fill={colorFor('shoulders')} opacity={opacityFor('shoulders')} />
          {/* Arms */}
          <rect x="9.5" y="24" width="4.5" height="22" rx="2.2" fill="#1e293b" />
          <rect x="34" y="24" width="4.5" height="22" rx="2.2" fill="#1e293b" />
          {/* Back */}
          <path d="M15 19 H33 L30 43 H18 Z" fill={colorFor('back')} opacity={opacityFor('back')} />
          {/* Glutes */}
          <ellipse cx="20" cy="49" rx="5.2" ry="5" fill={colorFor('glutes')} opacity={opacityFor('glutes')} />
          <ellipse cx="28" cy="49" rx="5.2" ry="5" fill={colorFor('glutes')} opacity={opacityFor('glutes')} />
          {/* Hamstrings */}
          <rect x="16" y="55" width="6.5" height="18" rx="3" fill={colorFor('legs')} opacity={opacityFor('legs')} />
          <rect x="25.5" y="55" width="6.5" height="18" rx="3" fill={colorFor('legs')} opacity={opacityFor('legs')} />
          {/* Calves */}
          <rect x="16.8" y="74.5" width="5" height="16" rx="2.5" fill="#1e293b" />
          <rect x="26.2" y="74.5" width="5" height="16" rx="2.5" fill="#1e293b" />
        </g>
      </svg>

      {/* Compact visual legend + target chips */}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex flex-wrap gap-1">
          {targetMuscles.map((m) => (
            <span
              key={m}
              className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-bold text-emerald-300"
            >
              {MUSCLE_LABELS[m]}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            오늘 집중
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            회복 중
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            휴식
          </span>
        </div>
      </div>
    </div>
  );
}
