import { BottomNav } from './components/layout/BottomNav';
import { HomePage } from './pages/HomePage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PostureLabPage } from './pages/PostureLabPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkoutPlayerPage } from './pages/WorkoutPlayerPage';
import { useWorkoutStore } from './store/useWorkoutStore';

export default function App() {
  const { activeTab, setActiveTab, activeRoutine, settings } = useWorkoutStore();

  if (!settings.onboardingCompleted) {
    return <OnboardingPage />;
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      <main className="mx-auto max-w-lg px-4 pt-safe">
        {activeTab === 'home' && <HomePage />}
        {activeTab === 'lab' && <PostureLabPage />}
        {activeTab === 'player' && <WorkoutPlayerPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelect={setActiveTab}
        hasActiveWorkout={Boolean(activeRoutine)}
      />
    </div>
  );
}
