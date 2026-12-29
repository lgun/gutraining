import type { Exercise } from '../../types/workout';
import { POSE_LIBRARY } from './poseData';
import {
  sculptedLimbPath,
  sculptedTorsoPath,
  shortsSegmentPath,
  sleeveSegmentPath,
} from './sculptedBody';

interface PostureThumbnailProps {
  exercise: Exercise;
  className?: string;
}

/**
 * 전체 20종 운동을 통일된 해부학 피트니스 일러스트 스타일로 표현하는 초경량 썸네일
 */
export function PostureThumbnail({ exercise, className = 'w-full h-24' }: PostureThumbnailProps) {
  const def = POSE_LIBRARY[exercise.poseArchetype];
  const pose = def.peak;

  return (
    <div
      className={`${className} relative overflow-hidden rounded-xl bg-[radial-gradient(ellipse_at_50%_40%,_rgba(16,185,129,0.14),_#0b1120_74%)] select-none`}
    >
      <svg viewBox="36 22 248 190" className="h-full w-full" aria-hidden="true">
        <ellipse cx="160" cy="205" rx="84" ry="5" fill="#1e293b" opacity="0.7" />

        {def.prop === 'wall' && (
          <rect x="74" y="32" width="14" height="172" rx="2" fill="#1e293b" />
        )}
        {def.prop === 'chair' && (
          <g fill="#334155">
            <rect x="62" y="148" width="48" height="8" rx="3" />
            <rect x="68" y="156" width="6" height="48" rx="2" />
            <rect x="98" y="156" width="6" height="48" rx="2" />
          </g>
        )}

        {/* Motion cue arrow */}
        <path
          d={def.motionArrow.d}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.2"
          strokeDasharray="4 4"
          opacity="0.65"
        />

        {/* Far limbs */}
        {pose.farKnee && pose.farAnkle && pose.farToe && (
          <g>
            <path d={sculptedLimbPath(pose.hip, pose.farKnee, 10, 6.5)} fill="#1e293b" />
            <path d={sculptedLimbPath(pose.farKnee, pose.farAnkle, 6.5, 4)} fill="#6e5343" />
          </g>
        )}
        {pose.farElbow && pose.farHand && (
          <g>
            <path d={sculptedLimbPath(pose.shoulder, pose.farElbow, 6.5, 4.8)} fill="#1e293b" />
            <path d={sculptedLimbPath(pose.farElbow, pose.farHand, 4.6, 3.4)} fill="#6e5343" />
          </g>
        )}

        {/* Main athletic figure */}
        <path d={sculptedLimbPath(pose.neck, pose.shoulder, 5, 7)} fill="#c79b7e" />
        <ellipse cx={pose.head.x} cy={pose.head.y} rx="10.2" ry="11.2" fill="#d8b094" />
        <path d={sculptedTorsoPath(pose.shoulder, pose.hip)} fill="#1f2937" stroke="#475569" strokeWidth="1" />
        <path d={sculptedLimbPath(pose.hip, pose.knee, 11.8, 7.2, 0.24, 0.2)} fill="#c79b7e" />
        <path d={shortsSegmentPath(pose.hip, pose.knee)} fill="#334155" stroke="#475569" strokeWidth="0.8" />
        <path d={sculptedLimbPath(pose.knee, pose.ankle, 7.2, 4.4, 0.08, 0.3)} fill="#d8b094" />
        <path d={sculptedLimbPath(pose.ankle, pose.toe, 4.6, 3.3)} fill="#d8b094" />
        <path d={sculptedLimbPath(pose.shoulder, pose.elbow, 7.8, 5.2, 0.18, 0.16)} fill="#c79b7e" />
        <path d={sleeveSegmentPath(pose.shoulder, pose.elbow)} fill="#1f2937" />
        <path d={sculptedLimbPath(pose.elbow, pose.hand, 5.2, 3.6)} fill="#d8b094" />

        {/* Subtle primary muscle emerald highlight */}
        <circle
          cx={
            exercise.primaryMuscles.includes('legs') || exercise.primaryMuscles.includes('glutes')
              ? (pose.hip.x + pose.knee.x) / 2
              : exercise.primaryMuscles.includes('core')
                ? (pose.shoulder.x + pose.hip.x) / 2
                : pose.shoulder.x
          }
          cy={
            exercise.primaryMuscles.includes('legs') || exercise.primaryMuscles.includes('glutes')
              ? (pose.hip.y + pose.knee.y) / 2
              : exercise.primaryMuscles.includes('core')
                ? (pose.shoulder.y + pose.hip.y) / 2
                : pose.shoulder.y
          }
          r="18"
          fill="#10b981"
          opacity="0.34"
        />

        {/* Kettlebell */}
        {pose.kettlebell && (
          <g>
            <path
              d={`M ${pose.kettlebell.x - 6} ${pose.kettlebell.y - 6} C ${pose.kettlebell.x - 7} ${pose.kettlebell.y - 16}, ${pose.kettlebell.x + 7} ${pose.kettlebell.y - 16}, ${pose.kettlebell.x + 6} ${pose.kettlebell.y - 6}`}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="3.2"
            />
            <circle
              cx={pose.kettlebell.x}
              cy={pose.kettlebell.y + 2}
              r="11.5"
              fill="#0f172a"
              stroke="#34d399"
              strokeWidth="1.8"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
