import {_service} from "@/entrypoints/service/_service";
import {config} from "@/entrypoints/utils/config";
import {CONTEXT_MENU_IDS} from "@/entrypoints/utils/constant";
import {customModelString, services, servicesType} from "@/entrypoints/utils/option";
import {syncReleaseNotesInstallState} from "@/entrypoints/utils/releaseNotes";
import {t} from "@/entrypoints/utils/i18n";
import {
    checkChromeTranslationAvailability,
    preloadChromeTranslationModel
} from "@/entrypoints/service/chrome-translator";
import { isSubtitleBatchTranslationMessage } from '@/entrypoints/service/subtitle'
import {
    clearVideoSubtitleCache,
    pruneVideoSubtitleCache,
    videoSubtitleCacheInternals,
} from '@/entrypoints/video/cache'
import { VideoSubtitleCacheMaintenance } from '@/entrypoints/video/cacheMaintenance'
import { isXSubtitleRequest, isXVideoSubtitleHost, loadXSubtitle } from '@/entrypoints/video/xSubtitle'
import { isRedditSubtitleRequest, isRedditVideoSubtitleHost, loadRedditSubtitle } from '@/entrypoints/video/redditSubtitle'
import { YOUTUBE_PLAYER_PAGE } from '@/entrypoints/video/youtubeEmbed'
import { prepareYouTubeEmbedRequest, PREPARE_YOUTUBE_EMBED_REQUEST } from '@/entrypoints/video/youtubeEmbedRequest'
import { translateInputWithCurrentService } from '@/entrypoints/service/inputTranslation'
import { getCustomProviderProtocol } from '@/entrypoints/utils/providerEndpoint'
import { buildUninstallFeedbackUrl } from '@/entrypoints/utils/uninstallFeedback'
import { resolveConfiguredTranslationModel } from '@/entrypoints/utils/modelSelection'
import {
    recordTranslationDiagnosticCacheHit,
    recordTranslationDiagnosticRequest,
    recordTranslationDiagnosticVisible,
    type TranslationDiagnosticMetadata,
} from '@/entrypoints/utils/translationDiagnostics'
import { handleTtsBackgroundMessage } from '@/entrypoints/utils/ttsBackground'
import { PAGE_TRANSLATION_STATUS_MESSAGE, type PageTranslationStatus } from '@/entrypoints/utils/pageTranslationStatus'
import {
    extractActiveTranslationPhase,
    TabTranslationStateStore,
    type TabTranslationPhase,
} from '@/entrypoints/utils/tabTranslationState'
import { getPdfReaderUrl, getRequestedPdfSource } from '@/entrypoints/pdf/url'
import { getEbookPageUrl } from '@/entrypoints/ebook/url'
import {
    forgetLoadedContentFeatures,
    loadContentFeatureForSender,
} from '@/entrypoints/utils/contentFeatureLoader'

function isTranslationMessage(message: any): boolean {
    if (typeof message?.origin === 'string' && message.origin.trim().length > 0) return true;
    if (isSubtitleBatchTranslationMessage(message)) return true;
    return message?.type === 'BATCH_TRANSLATION'
        && Array.isArray(message.origins)
        && message.origins.length > 0
        && message.origins.every((origin: unknown) => typeof origin === 'string' && origin.trim().length > 0);
}

function countTranslationCharacters(message: any): number {
    if (typeof message?.origin === 'string') return message.origin.length
    if (Array.isArray(message?.origins)) {
        return message.origins.reduce((total: number, origin: unknown) => (
            total + (typeof origin === 'string' ? origin.length : 0)
        ), 0)
    }
    if (isSubtitleBatchTranslationMessage(message)) {
        return message.job.entries.reduce((total, entry) => total + entry.text.length, 0)
    }
    return 0
}

function resolveDiagnosticService(): string {
    return servicesType.isCustom(config.service) ? 'custom' : config.service
}

function resolveDiagnosticModel(): string {
    if (servicesType.isCustom(config.service)) return 'custom'
    const configuredModel = config.model?.[config.service]
    if (configuredModel === customModelString) return 'custom'
    return resolveConfiguredTranslationModel(config.service, config) || 'none'
}

function runTranslationWithDiagnostics(serviceHandler: (message: any) => Promise<any>, message: any) {
    const startedAt = Date.now()
    const diagnostics = message.diagnostics as TranslationDiagnosticMetadata | undefined
    const diagnosticService = resolveDiagnosticService()
    const diagnosticModel = resolveDiagnosticModel()
    const request = serviceHandler(message)
    if (!diagnostics) return request

    return request.then(
        result => {
            void recordTranslationDiagnosticRequest({
                metadata: diagnostics,
                service: diagnosticService,
                model: diagnosticModel,
                characters: countTranslationCharacters(message),
                durationMs: Date.now() - startedAt,
                success: true,
            }).catch(() => undefined)
            return result
        },
        error => {
            void recordTranslationDiagnosticRequest({
                metadata: diagnostics,
                service: diagnosticService,
                model: diagnosticModel,
                characters: countTranslationCharacters(message),
                durationMs: Date.now() - startedAt,
                success: false,
                error,
            }).catch(() => undefined)
            throw error
        },
    )
}

export default defineBackground({
    persistent: {
        safari: false,
    },
    main() {
        const isContextMenuSupported = !!browser.contextMenus
        const loadedContentFeatures = new Map<string, Promise<void>>()
        const configureUninstallFeedback = () => {
            if (typeof browser.runtime.setUninstallURL !== 'function') return

            const uninstallUrl = buildUninstallFeedbackUrl(
                browser.runtime.getManifest().version,
                browser.i18n.getUILanguage(),
            )
            void browser.runtime.setUninstallURL(uninstallUrl).catch((error: unknown) => {
                console.warn('设置卸载反馈页面失败:', error)
            })
        }
        const videoSubtitleCacheMaintenance = new VideoSubtitleCacheMaintenance({
            alarms: browser.alarms,
            prune: () => pruneVideoSubtitleCache(),
            cacheKeyPrefix: videoSubtitleCacheInternals.cacheKeyPrefix,
            onError: error => console.warn('Video subtitle cache maintenance failed:', error),
        })

        browser.alarms.onAlarm.addListener((alarm: { name: string }) => {
            void videoSubtitleCacheMaintenance.handleAlarm(alarm.name)
        })
        browser.storage.onChanged.addListener((
            changes: Record<string, { newValue?: unknown }>,
            areaName: string,
        ) => {
            videoSubtitleCacheMaintenance.handleStorageChanges(changes, areaName)
        })
        void videoSubtitleCacheMaintenance.runNow()
        configureUninstallFeedback()

        browser.runtime.onInstalled.addListener((details: any) => {
            configureUninstallFeedback()
            void syncReleaseNotesInstallState(
                details?.reason,
                browser.runtime.getManifest().version
            ).catch((error) => {
                console.error('同步更新说明状态失败:', error);
            });
        });

        // 创建右键菜单项
        if (isContextMenuSupported) {
            try {
                // 创建父菜单
                browser.contextMenus.create({
                    id: 'onlytranslate-parent',
                    title: t('common.appName'),
                    contexts: ['page', 'selection'],
                });

                // 创建全文翻译子菜单
                browser.contextMenus.create({
                    id: CONTEXT_MENU_IDS.TRANSLATE_FULL_PAGE,
                    title: t('contextMenu.translateFullPage'),
                    parentId: 'onlytranslate-parent',
                    contexts: ['page', 'selection'],
                });

                // 创建撤销翻译子菜单
                browser.contextMenus.create({
                    id: CONTEXT_MENU_IDS.RESTORE_ORIGINAL,
                    title: t('contextMenu.restoreOriginal'),
                    parentId: 'onlytranslate-parent',
                    contexts: ['page', 'selection'],
                    enabled: false, // 初始状态为禁用
                });

                browser.contextMenus.create({
                    id: CONTEXT_MENU_IDS.OPEN_PDF,
                    title: t('pdf.openLink'),
                    contexts: ['link'],
                });

                // 监听右键菜单点击事件
                browser.contextMenus.onClicked.addListener((info: any, tab: any) => {
                    if (info.menuItemId === CONTEXT_MENU_IDS.OPEN_PDF && typeof info.linkUrl === 'string') {
                        void browser.tabs.create({ url: getPdfReaderUrl(info.linkUrl) });
                        return;
                    }
                    if (!tab?.id) return;

                    if (info.menuItemId === CONTEXT_MENU_IDS.TRANSLATE_FULL_PAGE) {
                        // 发送消息到内容脚本触发全文翻译
                        browser.tabs.sendMessage(tab.id, {
                            type: 'contextMenuTranslate',
                            action: 'fullPage'
                        }).catch((error: any) => {
                            console.error('Failed to send message to content script:', error);
                        });
                    } else if (info.menuItemId === CONTEXT_MENU_IDS.RESTORE_ORIGINAL) {
                        // 发送消息到内容脚本撤销翻译
                        browser.tabs.sendMessage(tab.id, {
                            type: 'contextMenuTranslate',
                            action: 'restore'
                        }).catch((error: any) => {
                            console.error('Failed to send message to content script:', error);
                        });
                    }
                });

            } catch (error) {
                console.error('Error setting up context menu:', error);
            }
        } else {
            console.log("不支持右键菜单")
        }

        // 更新右键菜单状态
        let contextMenuSyncGeneration = 0;
        const tabTranslationState = new TabTranslationStateStore({
            storageArea: browser.storage?.session,
            probeTabPhase: async (tabId: number) => {
                try {
                    const response = await browser.tabs.sendMessage(
                        tabId,
                        { type: 'contextMenuTranslate', action: 'getStatus' },
                        { frameId: 0 },
                    ) as { status?: string; pageTranslation?: PageTranslationStatus } | undefined;
                    if (response?.status !== 'success') return { known: false };
                    return {
                        known: true,
                        phase: extractActiveTranslationPhase(response.pageTranslation),
                    };
                } catch {
                    return { known: false };
                }
            },
            onError: error => console.warn('Failed to persist tab translation state:', error),
        });

        const applyContextMenus = (phase: TabTranslationPhase | undefined) => {
            const isTranslated = phase === 'translated';

            try {
                // 更新全文翻译菜单项
                browser.contextMenus.update(CONTEXT_MENU_IDS.TRANSLATE_FULL_PAGE, {
                    enabled: !phase,
                    title: isTranslated
                        ? `${t('contextMenu.translateFullPage')} (${t('contextMenu.translated')})`
                        : t('contextMenu.translateFullPage')
                });
                // 更新撤销翻译菜单项
                browser.contextMenus.update(CONTEXT_MENU_IDS.RESTORE_ORIGINAL, {
                    enabled: Boolean(phase),
                    title: phase
                        ? t('contextMenu.restoreOriginal')
                        : `${t('contextMenu.restoreOriginal')} (${t('contextMenu.notTranslated')})`
                });
            } catch (error) {
                console.error('Failed to update context menus:', error);
            }
        };

        const updateContextMenusImmediate = (tabId: number) => {
            contextMenuSyncGeneration += 1;
            applyContextMenus(tabTranslationState.get(tabId));
        };

        const syncContextMenusForTab = async (tabId: number) => {
            const generation = ++contextMenuSyncGeneration;
            const phase = await tabTranslationState.resolve(tabId);
            if (generation !== contextMenuSyncGeneration) return;
            applyContextMenus(phase);
        };

        if (isContextMenuSupported) {
            void tabTranslationState.hydrate().then(async () => {
                const activeTabs = await browser.tabs.query({ active: true, currentWindow: true }).catch(() => []);
                const activeTabId = activeTabs[0]?.id;
                if (typeof activeTabId === 'number') {
                    await syncContextMenusForTab(activeTabId);
                }
            });
        }

        // 监听标签页切换事件，更新菜单状态
        browser.tabs.onActivated.addListener((activeInfo: any) => {
            if (isContextMenuSupported) void syncContextMenusForTab(activeInfo.tabId);
        });

        // 监听标签页更新事件（页面刷新等）
        browser.tabs.onUpdated.addListener((tabId: any, changeInfo: any, tab: any) => {
            if (changeInfo.status === 'loading') {
                forgetLoadedContentFeatures(loadedContentFeatures, tabId)
                tabTranslationState.delete(tabId);
                if (isContextMenuSupported && tab?.active) updateContextMenusImmediate(tabId);
            }
        });

        // 监听标签页关闭事件，清理状态
        browser.tabs.onRemoved.addListener((tabId: any) => {
            tabTranslationState.delete(tabId);
            forgetLoadedContentFeatures(loadedContentFeatures, tabId)
        });

        // 处理翻译请求
        browser.runtime.onMessage.addListener((message: any, sender: any) => {
            if (message?.type === PAGE_TRANSLATION_STATUS_MESSAGE) {
                const tabId = sender.tab?.id;
                if (isContextMenuSupported && typeof tabId === 'number' && sender.frameId === 0) {
                    if (message.phase === 'pending' || message.phase === 'translated') {
                        tabTranslationState.set(tabId, message.phase);
                    } else {
                        tabTranslationState.delete(tabId, true);
                    }
                    if (sender.tab.active) updateContextMenusImmediate(tabId);
                }
                return Promise.resolve({ success: true });
            }
            if (message?.type === PREPARE_YOUTUBE_EMBED_REQUEST) {
                if (sender.url?.split('#')[0] !== browser.runtime.getURL(YOUTUBE_PLAYER_PAGE)) return Promise.resolve(false)
                return prepareYouTubeEmbedRequest().then(() => true, () => false)
            }

            const contentFeatureResponse = loadContentFeatureForSender(
                message,
                sender,
                browser.scripting,
                browser.tabs,
                loadedContentFeatures,
            )
            if (message?.type === 'LOAD_CONTENT_FEATURE') return contentFeatureResponse

            if (isXSubtitleRequest(message)) {
                const senderUrl = URL.canParse(sender.url) ? new URL(sender.url) : undefined
                if (senderUrl && isXVideoSubtitleHost(senderUrl.hostname)) return loadXSubtitle(message)
                return Promise.resolve({ status: 'failed' })
            }

            if (isRedditSubtitleRequest(message)) {
                const senderUrl = URL.canParse(sender.url) ? new URL(sender.url) : undefined
                if (senderUrl && isRedditVideoSubtitleHost(senderUrl.hostname)) return loadRedditSubtitle(message)
                return Promise.resolve({ status: 'failed' })
            }

            const ttsResponse = handleTtsBackgroundMessage(message)
            if (ttsResponse) return ttsResponse

            if (message?.type === 'TRANSLATION_DIAGNOSTIC_VISIBLE' && typeof message.sessionId === 'string') {
                return recordTranslationDiagnosticVisible(message.sessionId)
                    .then(() => ({ success: true }))
            }

            if (message?.type === 'TRANSLATION_DIAGNOSTIC_CACHE_HIT') {
                return recordTranslationDiagnosticCacheHit({
                    context: message.context ?? {},
                    characters: Number(message.characters) || 0,
                }).then(() => ({ success: true }))
            }

            if (message?.type === 'CLEAR_VIDEO_SUBTITLE_CACHE') {
                return clearVideoSubtitleCache()
                    .then(removed => ({ success: true, removed }))
                    .catch((error: unknown) => ({
                        success: false,
                        error: error instanceof Error ? error.message : String(error),
                    }));
            }

            // 处理输入框翻译请求
            if (message?.type === 'inputBoxTranslation') {
                const diagnostics = message.diagnostics as TranslationDiagnosticMetadata | undefined
                const startedAt = Date.now()
                const diagnosticService = resolveDiagnosticService()
                const diagnosticModel = resolveDiagnosticModel()
                return translateInputWithCurrentService({
                    text: message.text,
                    targetLang: message.targetLang,
                    context: message.context,
                    diagnostics,
                })
                    .then(translatedText => {
                        if (diagnostics) {
                            void recordTranslationDiagnosticRequest({
                                metadata: diagnostics,
                                service: diagnosticService,
                                model: diagnosticModel,
                                characters: typeof message.text === 'string' ? message.text.length : 0,
                                durationMs: Date.now() - startedAt,
                                success: true,
                            }).catch(() => undefined)
                        }
                        return { success: true, translatedText }
                    })
                    .catch(error => {
                        if (diagnostics) {
                            void recordTranslationDiagnosticRequest({
                                metadata: diagnostics,
                                service: diagnosticService,
                                model: diagnosticModel,
                                characters: typeof message.text === 'string' ? message.text.length : 0,
                                durationMs: Date.now() - startedAt,
                                success: false,
                                error,
                            }).catch(() => undefined)
                        }
                        return { success: false, error: error instanceof Error ? error.message : String(error) }
                    });
            }

            // 处理 Chrome AI 翻译可用性检查
            if (message?.type === 'CHROME_AI_CHECK_AVAILABILITY') {
                return checkChromeTranslationAvailability(
                    message.sourceLang || 'en',
                    message.targetLang || 'zh-Hans'
                );
            }

            // 处理 Chrome AI 翻译预下载
            if (message?.type === 'CHROME_AI_PRELOAD_MODEL') {
                return preloadChromeTranslationModel(
                    message.sourceLang || 'en',
                    message.targetLang || 'zh-Hans',
                    (progress) => {
                        // 发送进度更新到 options 页面
                        browser.runtime.sendMessage({
                            type: 'CHROME_AI_PRELOAD_PROGRESS',
                            sourceLang: message.sourceLang || 'en',
                            targetLang: message.targetLang || 'zh-Hans',
                            progress
                        }).catch(() => {}); // 忽略发送错误
                    }
                );
            }

            if (message?.type === 'openOptionsPage') {
                return browser.runtime.openOptionsPage()
                    .then(() => ({ success: true }))
                    .catch((error: unknown) => ({ success: false, error: error instanceof Error ? error.message : String(error) }));
            }

            if (message?.type === 'openPdfReader' && typeof message.sourceUrl === 'string') {
                const source = getRequestedPdfSource(`?source=${encodeURIComponent(message.sourceUrl)}`)
                if (!source) return { success: false, error: 'Invalid PDF source URL' }
                return browser.tabs.create({ url: getPdfReaderUrl(source) })
                    .then(() => ({ success: true }))
                    .catch((error: unknown) => ({ success: false, error: error instanceof Error ? error.message : String(error) }));
            }

            if (message?.type === 'openEbookLibrary') {
                return browser.tabs.create({ url: getEbookPageUrl() })
                    .then(() => ({ success: true }))
                    .catch((error: unknown) => ({ success: false, error: error instanceof Error ? error.message : String(error) }));
            }

            // 不是翻译消息的 runtime 通信不应进入翻译服务，避免空原文触发 AI 幻觉。
            if (!isTranslationMessage(message)) {
                return undefined;
            }

            // 处理普通翻译请求
            const customProvider = servicesType.isCustom(config.service)
                ? config.customProviders?.find(provider => provider.id === config.service)
                : undefined
            const handlerKey = customProvider && getCustomProviderProtocol(customProvider) === 'anthropic'
                ? services.claude
                : servicesType.isCustom(config.service)
                    ? services.openai
                    : config.service
            const serviceHandler = _service[handlerKey];

            if (!serviceHandler) {
                return Promise.reject(new Error(`Unsupported translation service: ${config.service}`));
            }

            return runTranslationWithDiagnostics(serviceHandler, message);
        });
    }
});
