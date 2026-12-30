import { Activity, BookOpen, Home, Settings } from 'lucide-react';
import type { AppTab } from '../../types/workout';

interface BottomNavProps {
  activeTab: AppTab;
  onSelect: (tab: AppTab) => void;
  hasActiveWorkout: boolean;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'lab', label: '동작', icon: BookOpen },
  { id: 'player', label: '운동', icon: Activity },
  { id: 'settings', label: '설정', icon: Settings },
];

export function BottomNav({ activeTab, onSelect, hasActiveWorkout }: BottomNavProps) {
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-lg pb-safe"
      aria-label="하단 내비게이션"
    >
      <div className="mx-auto max-w-lg grid grid-cols-4 px-2 pt-1.5 pb-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition ${
                isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                {id === 'player' && hasActiveWorkout && (
                  <span className="absolute -top-0.5 -right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
