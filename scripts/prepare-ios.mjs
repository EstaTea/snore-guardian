import { existsSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const plistPath = resolve('ios/App/App/Info.plist');
if (!existsSync(plistPath)) {
  console.error('请先在 Mac 上运行 npx cap add ios，再运行此命令。');
  process.exit(1);
}

// plistlib preserves all existing permission/signing values and supports XML/binary plists.
execFileSync('python3', ['-c', `
import plistlib, sys
path = sys.argv[1]
with open(path, 'rb') as f:
    data = plistlib.load(f)
data['NSMicrophoneUsageDescription'] = '用于在您主动开始睡眠监测后，在设备内分析环境声音和疑似鼾声；不保存或上传原始音频。'
with open(path, 'wb') as f:
    plistlib.dump(data, f, sort_keys=False)
`, plistPath], { stdio: 'inherit' });

const catalog = resolve('ios/App/App/Assets.xcassets/AppIcon.appiconset');
mkdirSync(catalog, { recursive: true });
copyFileSync(resolve('public/app-icon-1024.png'), resolve(catalog, 'AppIcon-1024.png'));
writeFileSync(resolve(catalog, 'Contents.json'), JSON.stringify({
  images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
  info: { author: 'xcode', version: 1 },
}, null, 2) + '\n');
console.log('已配置 iOS 麦克风权限说明和不透明 1024×1024 App 图标。');