const fs = require('fs');
const crypto = require('crypto');
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Each app owns its cache; simultaneous --clear builds must not erase a sibling's files.
config.cacheStores = config.cacheStores.map((store) => new store.constructor({root:path.resolve(__dirname,'.cache/metro')}));
config.cacheVersion = (config.cacheVersion || '') + '-localization-' + crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'scripts/localize-ui-literals.cjs'))).digest('hex');

// تنظیمات resolver
config.resolver.sourceExts = [...config.resolver.sourceExts, 'web.js', 'web.jsx', 'web.ts', 'web.tsx'];

// اضافه کردن platformExtensions
config.resolver.platforms = ['web', 'ios', 'android'];

// Custom resolver برای react-native-maps در وب
const originalResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // برای وب، react-native-maps را با shim جایگزین می‌کنیم
  if (platform === 'web' && moduleName === 'react-native-maps') {
    return {
      filePath: path.resolve(__dirname, 'components/react-native-maps.web.js'),
      type: 'sourceFile',
    };
  }

  // استفاده از resolver پیش‌فرض برای سایر ماژول‌ها
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
