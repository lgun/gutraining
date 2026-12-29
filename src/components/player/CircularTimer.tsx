interface CircularTimerProps {
  secondsLeft: number;
  totalSeconds: number;
  phase: 'ready' | 'work' | 'rest';
  label: string;
  sublabel?: string;
  compact?: boolean;
}

export function CircularTimer({
  secondsLeft,
  totalSeconds,
  phase,
  label,
  sublabel,
  compact = false,
}: CircularTimerProps) {
  const size = compact ? 168 : 216;
  const stroke = compact ? 9 : 11;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 0;
  const dashOffset = circumference * (1 - ratio);

  const colorClasses =
    phase === 'work'
      ? { stroke: '#10b981', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' }
      : phase === 'rest'
        ? { stroke: '#38bdf8', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40' }
        : { stroke: '#fbbf24', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40' };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="relative flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90 drop-shadow-[0_0_24px_rgba(16,185,129,0.18)]">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1e293b"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={colorClasses.stroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-300 ease-linear"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span
          className={`rounded-full border font-bold tracking-wide ${
            compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
          } ${colorClasses.badge}`}
        >
          {label}
        </span>
        <span
          className={`font-mono font-black tracking-tight text-white tabular-nums ${
            compact ? 'mt-1.5 text-4xl' : 'mt-2 text-5xl'
          }`}
        >
          {secondsLeft >= 60 ? `${mm}:${ss}` : `${secondsLeft}`}
        </span>
        {sublabel && (
          <span className={`${compact ? 'mt-0.5 text-[11px]' : 'mt-1 text-xs'} text-slate-400`}>
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}
