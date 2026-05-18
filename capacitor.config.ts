import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lovable.d93896f6c4324093bc47f0f433486452',
  appName: 'snore-guardian',
  webDir: 'dist',
  // ⚠️ 发布到 App Store 前请保持下面 server 配置被注释。
  // 仅本地开发调试时启用以获得 Lovable 沙箱热重载。
  // server: {
  //   url: 'https://d93896f6-c432-4093-bc47-f0f433486452.lovableproject.com?forceHideBadge=true',
  //   cleartext: true
  // }
};

export default config;
