import { useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/layout/BottomNav';
import { HomePage } from './pages/HomePage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PostureLabPage } from './pages/PostureLabPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkoutPlayerPage } from './pages/WorkoutPlayerPage';
import { useWorkoutStore } from './store/useWorkoutStore';
import { dispatchBackHandlers } from './utils/backNavigation';

export default function App() {
  const { activeTab, setActiveTab, goBackTab, activeRoutine, settings } = useWorkoutStore();
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const lastBackAtRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  // 안드로이드 하드웨어/제스처 뒤로가기 네이티브 브릿지 핸들러
  useEffect(() => {
    const handleNativeBack = (): 'handled' | 'exit' => {
      // 1) 열려있는 모달·바텀시트·플레이어 종료 확인이 최우선으로 처리
      if (dispatchBackHandlers()) {
        return 'handled';
      }

      // 2) 온보딩 중이 아닌 경우: 이전 탭으로 복귀 (홈으로 바로 종료되지 않음)
      if (settings.onboardingCompleted && goBackTab()) {
        return 'handled';
      }

      // 3) 루트 화면(홈 또는 온보딩 1단계): 2초 이내 2회 누를 때만 앱 종료
      const now = Date.now();
      if (now - lastBackAtRef.current < 2000) {
        return 'exit';
      }
      lastBackAtRef.current = now;
      setExitToastVisible(true);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setExitToastVisible(false);
        toastTimerRef.current = null;
      }, 2000);
      return 'handled';
    };

    window.__guHandleBack = handleNativeBack;
    return () => {
      delete window.__guHandleBack;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [settings.onboardingCompleted, goBackTab]);

  // 운동 플레이어 진행 중에는 하단 내비바를 숨겨 오터치와 버튼 겹침을 원천 차단
  const hideBottomNav = activeTab === 'player' && Boolean(activeRoutine);

  if (!settings.onboardingCompleted) {
    return (
      <>
        <OnboardingPage />
        {exitToastVisible && <ExitToast />}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      <main className="mx-auto max-w-lg px-4 pt-safe">
        {activeTab === 'home' && <HomePage />}
        {activeTab === 'lab' && <PostureLabPage />}
        {activeTab === 'player' && <WorkoutPlayerPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </main>

      {!hideBottomNav && (
        <BottomNav
          activeTab={activeTab}
          onSelect={setActiveTab}
          hasActiveWorkout={Boolean(activeRoutine)}
        />
      )}

      {exitToastVisible && <ExitToast />}
    </div>
  );
}

function ExitToast() {
  return (
    <div className="pointer-events-none fixed bottom-24 inset-x-0 z-50 flex justify-center px-4">
      <div className="rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-xs font-bold text-slate-100 shadow-xl backdrop-blur-md">
        한 번 더 누르면 앱이 종료됩니다
      </div>
    </div>
  );
}
