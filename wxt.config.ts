import { defineConfig } from 'wxt';
import vue from '@vitejs/plugin-vue';
import { relative, resolve, sep } from 'path';
import fs from 'fs';
import { YOUTUBE_EMBED_MATCH } from './entrypoints/video/youtubeEmbed';


const packageJson = JSON.parse(fs.readFileSync(resolve(__dirname, 'package.json'), 'utf-8'));
const generatedDevDirectories = new Set([
    '.pnpm-store',
    'output',
    '.playwright-cli',
    'coverage',
    'benchmark-results',
]);
const edgeBinary = process.platform === 'win32'
    ? [
        process.env['ProgramFiles(x86)'],
        process.env.ProgramFiles,
        process.env.LOCALAPPDATA,
    ]
        .filter((basePath): basePath is string => Boolean(basePath))
        .map(basePath => resolve(basePath, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
        .find(candidate => fs.existsSync(candidate))
    : undefined;


// See https://wxt.dev/api/config.html
export default defineConfig({
    ...(edgeBinary ? {
        webExt: {
            binaries: {
                edge: edgeBinary,
            },
        },
    } : {}),
    modules: ['@wxt-dev/webextension-polyfill'],
    watchOptions: {
        // 仅忽略项目根目录下的缓存和测试产物，保留源码目录中的同名子目录。
        ignored: (filePath) => generatedDevDirectories.has(relative(__dirname, filePath).split(sep, 1)[0]),
    },
    imports: {
        addons: {
            vueTemplate: true,
        },
    },
    vite: () => ({
        plugins: [vue() as any],
        optimizeDeps: {
            // Scan extension entry points for dependency optimization.
            entries: ['entrypoints/**/*.html'],
        },
        define: {
            'process.env.VUE_APP_VERSION': JSON.stringify(packageJson.version),
        }
    }),
    zip: {
        name: 'OnlyTranslate',
        artifactTemplate: '{{name}}-v{{version}}-{{browser}}.zip',
    },
    hooks: {
        'build:manifestGenerated': (wxt, manifest) => {
            // Safari MV3 的 Service Worker 跨源 fetch 存在 WebKit CORS 限制，改用非持久后台脚本以正常应用 host_permissions。
            if (
                wxt.config.browser === 'safari'
                && wxt.config.manifestVersion === 3
                && manifest.background
                && 'service_worker' in manifest.background
                && typeof manifest.background.service_worker === 'string'
            ) {
                const { service_worker, type } = manifest.background;
                manifest.background = {
                    ...(type ? { type } : {}),
                    scripts: [service_worker],
                } as any;
            }
        },
    },
    manifest: ({ browser, manifestVersion }) => ({
        name: '__MSG_extName__',
        description: '__MSG_extDescription__',
        homepage_url: 'https://onlytranslate.top/',
        default_locale: 'zh_CN',
        ...(browser === 'firefox' ? {
            browser_specific_settings: {
                gecko: {
                    id: 'onlytranslate@onlytranslate.top',
                    strict_min_version: '140.0',
                    data_collection_permissions: {
                        required: ['websiteContent', 'authenticationInfo'],
                        optional: [
                            'personalCommunications',
                            'personallyIdentifyingInfo',
                            'browsingActivity',
                            'technicalAndInteraction',
                        ],
                    },
                },
                gecko_android: {
                    strict_min_version: '142.0',
                },
            },
        } : {}),
        ...(browser === 'safari' ? {
            browser_specific_settings: {
                safari: {
                    strict_min_version: '17.4',
                },
            } as any,
        } : {}),
        permissions: [
            'storage',
            'contextMenus',
            ...(browser === 'chrome' ? ['offscreen'] : []),
            'scripting',
            'declarativeNetRequestWithHostAccess',
            'alarms',
            'unlimitedStorage',
            ...(browser === 'firefox' || browser === 'safari' ? [] : ['tts']),
        ],
        host_permissions: ['<all_urls>'],
        web_accessible_resources: manifestVersion === 2
            ? ['youtube-player.html'] as any
            : [{
                resources: ['youtube-player.html'],
                matches: ['https://x.com/*', 'https://twitter.com/*', 'https://threads.com/*', 'https://www.threads.com/*'],
            }],
        content_security_policy: {
            extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
        },
        action: {
            default_title: '__MSG_extName__',
        },
        // 直接在 manifest 中声明 MAIN world 脚本，绕开 WXT entrypoint 命名体系。
        // public/video-subtitle-inject.js 会被 WXT 原样复制到扩展根目录。
        // Chrome 加载 manifest content_scripts 时会绕过页面 CSP，不受 YouTube 等限制。
        content_scripts: [
            {
                // 仅注入已支持的视频平台，避免在无关站点执行 XHR/fetch hook。
                // 如需新增平台，在此同步添加对应域名。
                matches: [
                    '*://*.youtube.com/*',
                    '*://*.youtubekids.com/*',
                    '*://*.udemy.com/*',
                    '*://*.coursera.org/*',
                    '*://*.khanacademy.org/*',
                ],
                js: ['video-subtitle-inject.js'],
                exclude_matches: [YOUTUBE_EMBED_MATCH],
                world: 'MAIN',
                run_at: 'document_start',
            } as any,
            {
                matches: [YOUTUBE_EMBED_MATCH],
                all_frames: true,
                js: ['video-subtitle-inject.js'],
                world: 'MAIN',
                run_at: 'document_start',
            } as any,
        ],
    }),

});
