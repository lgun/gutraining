import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lgun.gutraining',
  appName: 'GuTraining',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_gutraining',
      iconColor: '#10B981',
    },
  },
};

export default config;
