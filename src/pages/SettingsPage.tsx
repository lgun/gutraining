import { useState } from 'react';
import {
  Ban,
  Bell,
  BellRing,
  Dumbbell,
  Music,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sun,
  User,
  Vibrate,
  Volume2,
  X,
} from 'lucide-react';
import { EXERCISES, EXERCISE_MAP } from '../data/exercises';
import { useWorkoutStore } from '../store/useWorkoutStore';
import { playWorkStart, speakKorean, unlockAudio } from '../utils/audio';
import {
  sendTestWorkoutNotification,
  syncWorkoutReminders,
  triggerHapticImpact,
} from '../utils/native';

const WEEKDAYS = [
  { idx: 0, label: '일' },
  { idx: 1, label: '월' },
  { idx: 2, label: '화' },
  { idx: 3, label: '수' },
  { idx: 4, label: '목' },
  { idx: 5, label: '금' },
  { idx: 6, label: '토' },
];

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    toggleExcludedExercise,
    setPropExcluded,
    updateNotification,
    reopenOnboarding,
    resetAllData,
  } = useWorkoutStore();

  const wallIds = EXERCISES.filter((e) => e.requiresProp === 'wall').map((e) => e.id);
  const chairIds = EXERCISES.filter((e) => e.requiresProp === 'chair').map((e) => e.id);
  const allWallExcluded =
    wallIds.length > 0 && wallIds.every((id) => settings.excludedExerciseIds.includes(id));
  const allChairExcluded =
    chairIds.length > 0 && chairIds.every((id) => settings.excludedExerciseIds.includes(id));
  const [noticeMsg, setNoticeMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const timeValue = `${String(settings.notification.hour).padStart(2, '0')}:${String(
    settings.notification.minute,
  ).padStart(2, '0')}`;

  const toggleDay = (dayIdx: number) => {
    const exists = settings.notification.days.includes(dayIdx);
    const nextDays = exists
      ? settings.notification.days.filter((d) => d !== dayIdx)
      : [...settings.notification.days, dayIdx].sort((a, b) => a - b);
    updateNotification({ days: nextDays });
  };

  const handleTimeChange = (val: string) => {
    const [hStr, mStr] = val.split(':');
    const hour = parseInt(hStr, 10);
    const minute = parseInt(mStr, 10);
    if (!Number.isNaN(hour) && !Number.isNaN(minute)) {
      updateNotification({ hour, minute });
    }
  };

  const handleSaveReminders = async () => {
    const result = await syncWorkoutReminders(settings.notification);
    setNoticeMsg({ ok: result.ok, text: result.message });
  };

  const handleTestNotification = async () => {
    const result = await sendTestWorkoutNotification();
    setNoticeMsg({ ok: result.ok, text: result.message });
  };

  return (
    <div className="space-y-4 pb-32">
      <header className="pt-1">
        <h1 className="text-xl font-black text-white">설정</h1>
      </header>

      {/* 알림 */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-bold text-white">운동 알림</span>
          </div>
          <Switch
            checked={settings.notification.enabled}
            onChange={(v) => updateNotification({ enabled: v })}
          />
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((d) => {
            const selected = settings.notification.days.includes(d.idx);
            return (
              <button
                key={d.idx}
                type="button"
                onClick={() => toggleDay(d.idx)}
                className={`h-9 rounded-full text-xs font-bold border transition ${
                  selected
                    ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                    : 'bg-slate-950 border-slate-800 text-slate-500'
                }`}
              >
                {d.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-slate-950 border border-slate-800 px-3.5 py-2">
          <span className="text-xs font-semibold text-slate-400">시간</span>
          <input
            type="time"
            value={timeValue}
            onChange={(e) => handleTimeChange(e.target.value)}
            aria-label="알림 시간"
            className="bg-transparent text-sm font-black text-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleSaveReminders}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs font-black text-slate-950 transition"
          >
            <BellRing className="w-3.5 h-3.5" />
            저장
          </button>
          <button
            type="button"
            onClick={handleTestNotification}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-slate-100 transition"
          >
            <Send className="w-3.5 h-3.5 text-emerald-400" />
            테스트
          </button>
        </div>

        {noticeMsg && (
          <div
            className={`rounded-xl px-3 py-2 text-xs border ${
              noticeMsg.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            {noticeMsg.text}
          </div>
        )}
      </section>

      {/* 사운드 & 화면 */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/90 divide-y divide-slate-800/80 px-4">
        <SettingRow
          icon={<Volume2 className="w-4 h-4 text-emerald-400" />}
          label="음성 코칭 (TTS)"
          checked={settings.ttsEnabled}
          onChange={(v) => updateSettings({ ttsEnabled: v })}
          onTest={() =>
            speakKorean(
              settings.hasKettlebell ? '고블릿 스쿼트, 준비하세요.' : '맨몸 스쿼트, 준비하세요.',
              true,
            )
          }
        />
        <SettingRow
          icon={<BellRing className="w-4 h-4 text-sky-400" />}
          label="효과음"
          checked={settings.sfxEnabled}
          onChange={(v) => updateSettings({ sfxEnabled: v })}
          onTest={() => {
            unlockAudio();
            playWorkStart(true);
          }}
        />
        <SettingRow
          icon={<Music className="w-4 h-4 text-amber-400" />}
          label="메트로놈"
          checked={settings.metronomeEnabled}
          onChange={(v) => updateSettings({ metronomeEnabled: v })}
        />
        <SettingRow
          icon={<Vibrate className="w-4 h-4 text-violet-400" />}
          label="진동"
          checked={settings.hapticsEnabled}
          onChange={(v) => {
            updateSettings({ hapticsEnabled: v });
            if (v) triggerHapticImpact(true, 'medium');
          }}
        />
        <SettingRow
          icon={<Sun className="w-4 h-4 text-emerald-300" />}
          label="화면 켜짐 유지"
          checked={settings.keepAwakeEnabled}
          onChange={(v) => updateSettings({ keepAwakeEnabled: v })}
        />
      </section>

      {/* 장비 */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-amber-300" />
            <span className="text-sm font-bold text-white">케틀벨 보유</span>
          </div>
          <Switch
            checked={settings.hasKettlebell}
            onChange={(v) => updateSettings({ hasKettlebell: v })}
          />
        </div>

        {settings.hasKettlebell && (
          <div className="grid grid-cols-5 gap-1.5">
            {[8, 12, 16, 20, 24].map((kg) => {
              const active = settings.kettlebellWeightKg === kg;
              return (
                <button
                  key={kg}
                  type="button"
                  onClick={() => updateSettings({ kettlebellWeightKg: kg })}
                  className={`rounded-xl py-2 text-xs font-extrabold border transition ${
                    active
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {kg}kg
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 비선호 / 공간 제약 동작 제외 */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-400" />
            <span className="text-sm font-bold text-white">제외한 운동</span>
          </div>
          <span className="rounded-lg bg-slate-950 px-2 py-0.5 text-[11px] font-bold text-slate-400">
            {settings.excludedExerciseIds.length}개
          </span>
        </div>

        <div className="divide-y divide-slate-800/80 rounded-2xl bg-slate-950 border border-slate-800 px-3">
          <div className="flex items-center justify-between py-2.5 gap-3">
            <div>
              <div className="text-xs font-bold text-slate-100">벽 필요 동작 제외</div>
              <div className="text-[10px] text-slate-500">월 싯</div>
            </div>
            <Switch
              checked={allWallExcluded}
              onChange={(v) => setPropExcluded('wall', v)}
            />
          </div>
          <div className="flex items-center justify-between py-2.5 gap-3">
            <div>
              <div className="text-xs font-bold text-slate-100">의자 필요 동작 제외</div>
              <div className="text-[10px] text-slate-500">불가리안 스플릿 스쿼트 · 체어 딥스</div>
            </div>
            <Switch
              checked={allChairExcluded}
              onChange={(v) => setPropExcluded('chair', v)}
            />
          </div>
        </div>

        {settings.excludedExerciseIds.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {settings.excludedExerciseIds.map((id) => {
              const ex = EXERCISE_MAP[id];
              if (!ex) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggleExcludedExercise(id)}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-200 transition"
                >
                  <span>{ex.name}</span>
                  <X className="w-3 h-3 text-rose-400" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 목표 */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-bold text-white">목표</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="rounded-2xl bg-slate-950 border border-slate-800 p-2.5 block">
            <span className="text-[10px] text-slate-500">키 (cm)</span>
            <input
              type="number"
              value={settings.heightCm}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) updateSettings({ heightCm: v });
              }}
              className="mt-0.5 w-full bg-transparent text-sm font-black text-white focus:outline-none"
            />
          </label>
          <label className="rounded-2xl bg-slate-950 border border-slate-800 p-2.5 block">
            <span className="text-[10px] text-slate-500">시작 (kg)</span>
            <input
              type="number"
              step="0.1"
              value={settings.startWeightKg}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) updateSettings({ startWeightKg: v });
              }}
              className="mt-0.5 w-full bg-transparent text-sm font-black text-white focus:outline-none"
            />
          </label>
          <label className="rounded-2xl bg-slate-950 border border-slate-800 p-2.5 block">
            <span className="text-[10px] text-slate-500">목표 (kg)</span>
            <input
              type="number"
              step="0.1"
              value={settings.targetWeightKg}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) updateSettings({ targetWeightKg: v });
              }}
              className="mt-0.5 w-full bg-transparent text-sm font-black text-emerald-300 focus:outline-none"
            />
          </label>
        </div>
      </section>

      {/* 초기 설정 & 초기화 */}
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={reopenOnboarding}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-300"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          초기 설정 다시하기
        </button>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-400"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            기록 초기화
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                resetAllData();
                setConfirmReset(false);
                setNoticeMsg({ ok: true, text: '초기화되었습니다.' });
              }}
              className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white"
            >
              삭제 확인
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative shrink-0 inline-flex h-6 w-11 items-center rounded-full transition ${
        checked ? 'bg-emerald-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function SettingRow({
  icon,
  label,
  checked,
  onChange,
  onTest,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  onTest?: () => void;
}) {
  return (
    <div className="flex items-center justify-between py-3 gap-3">
      <div className="flex items-center gap-2.5">
        {icon}
        <span className="text-xs font-bold text-slate-100">{label}</span>
        {onTest && (
          <button
            type="button"
            onClick={onTest}
            className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-slate-700"
          >
            테스트
          </button>
        )}
      </div>
      <Switch checked={checked} onChange={onChange} />
    </div>
  );
}
