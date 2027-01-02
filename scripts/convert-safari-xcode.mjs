#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const extensionDir = path.join(root, '.output/safari-mv3');
const manifestPath = path.join(extensionDir, 'manifest.json');
const defaultProjectDir = path.join(root, '.output/safari-xcode');

const args = process.argv.slice(2);
let shouldOpenXcode = false;
let projectDir = defaultProjectDir;
let bundleIdentifier = 'top.onlytranslate.safari';

for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--open') {
    shouldOpenXcode = true;
  } else if (arg === '--project-location' && args[index + 1]) {
    projectDir = path.resolve(root, args[index + 1]);
    index += 1;
  } else if (arg === '--bundle-identifier' && args[index + 1]) {
    bundleIdentifier = args[index + 1];
    index += 1;
  } else if (arg === '--help' || arg === '-h') {
    printHelp();
    process.exit(0);
  } else {
    console.error(`未知参数: ${arg}`);
    printHelp();
    process.exit(1);
  }
}

if (!fs.existsSync(manifestPath)) {
  console.error('未找到 Safari 构建产物 .output/safari-mv3/manifest.json，请先运行: pnpm build:safari');
  process.exit(1);
}

const converterCheck = spawnSync('xcrun', ['--find', 'safari-web-extension-converter'], {
  encoding: 'utf8',
});

if (converterCheck.status !== 0) {
  console.error('当前环境未检测到 Xcode 的 safari-web-extension-converter 工具。');
  console.error('');
  console.error('如果只是本机在 Safari 中安装使用（无需上架 App Store，也无需安装 Xcode）：');
  console.error('  1. 打开 Safari -> 设置 -> 高级，勾选「在菜单栏中显示 Web 开发者功能」');
  console.error('  2. 进入「开发者」标签页（或菜单栏「开发」），勾选「允许未签名的扩展」');
  console.error('  3. 点击「添加临时扩展…」，选择以下目录即可直接启用：');
  console.error(`     ${extensionDir}`);
  console.error('');
  console.error('如果需要生成常驻本地的 macOS 宿主应用（.app），请先安装 Xcode 并执行:');
  console.error('  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer');
  console.error('  pnpm safari:xcode --open');
  process.exit(1);
}

fs.mkdirSync(projectDir, { recursive: true });

const converterArgs = [
  'safari-web-extension-converter',
  extensionDir,
  '--project-location',
  projectDir,
  '--app-name',
  'OnlyTranslate',
  '--bundle-identifier',
  bundleIdentifier,
  '--macos-only',
  '--swift',
  '--force',
  ...(shouldOpenXcode ? [] : ['--no-open']),
];

const convertResult = spawnSync('xcrun', converterArgs, {
  stdio: 'inherit',
});

if (convertResult.status !== 0) {
  process.exit(convertResult.status ?? 1);
}

console.log('');
console.log(`已生成 Safari Xcode 工程: ${path.relative(root, projectDir)}`);
console.log('后续步骤（本机安装，无需上架）：');
console.log('  1. 在 Xcode 中打开生成的工程，选择 "OnlyTranslate (macOS)" 运行一次');
console.log('  2. 在 Safari 菜单栏「开发」中勾选「允许未签名的扩展」（或使用个人 Apple ID 本地签名）');
console.log('  3. 在 Safari -> 设置 -> 扩展 中勾选启用「只译」');

function printHelp() {
  console.log('Usage: pnpm safari:xcode [--open] [--project-location <dir>] [--bundle-identifier <id>]');
}
