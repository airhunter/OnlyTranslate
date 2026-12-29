import { services, servicesType } from "./option";
import { urls } from "./constant";
import { resolveGeminiTranslationPolicy } from "./modelCapabilities";
import { fetchWithCustomProviderCompatibility, isIndexTranslateRequest } from './providerCompatibility';
import { parseBatchTranslationContent } from '../service/batch';
import { renderBatchTranslationPrompt, renderTranslationPrompt, type RenderedTranslationPrompt } from './translationPrompt';
import type { CustomProvider, CustomProviderProtocol } from "./model";
import {
  getCustomProviderProtocol,
  resolveCustomProviderEndpoint,
} from "./providerEndpoint";

interface TestConnectionConfig {
  token: Record<string, string>;
  proxy: Record<string, string>;
  model?: Record<string, string>;
  customModel?: Record<string, string>;
  customProviders?: CustomProvider[];
}

export type ConnectionTestCode =
  | "success"
  | "unsupported"
  | "missing-token"
  | "missing-url"
  | "missing-model"
  | "invalid-translation"
  | "invalid-batch"
  | "auth-failed"
  | "not-found"
  | "request-failed"
  | "timeout"
  | "network-error";

export type ConnectionTestResult =
  | { success: true; code: "success"; translatedText: string; batchVerified?: boolean }
  | { success: false; code: Exclude<ConnectionTestCode, "success">; detail?: string };

function translationResult(text: string): ConnectionTestResult {
  const translatedText = text.trim();
  // 所有连接测试都指定译为中文，空内容和原样返回的英文都不能通过。
  return /\p{Script=Han}/u.test(translatedText)
    ? { success: true, code: "success", translatedText }
    : { success: false, code: "invalid-translation" };
}

async function readTestResponse(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "未知错误";
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === "AbortError"
    : error instanceof Error && error.name === "AbortError";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? value as Record<string, unknown> : null;
}

/**
 * Test connection for a translation service
 * @param service The service name
 * @param config The config object with token and proxy
 * @returns Promise with success status and message
 */
export async function testConnection(
  service: string,
  config: TestConnectionConfig
): Promise<ConnectionTestResult> {
  const timeout = 10000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    if (service === services.microsoft) {
      return await testMicrosoft(controller.signal);
    }

    if (servicesType.isAI(service)) {
      return await testAI(service, config, controller.signal);
    }

    if (service === services.deepL) {
      return await testDeepL(config, controller.signal);
    }

    return { success: false, code: "unsupported" };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function testMicrosoft(signal: AbortSignal): Promise<ConnectionTestResult> {
  try {
    const translateResp = await fetch(
      "https://edge.microsoft.com/translate/translatetext?from=&to=zh-Hans&isEnterpriseClient=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["hello"]),
        signal,
      }
    );

    if (!translateResp.ok) {
      const errorBody = await translateResp.text();
      return {
        success: false,
        code: "request-failed",
        detail: `${translateResp.status} ${translateResp.statusText} ${errorBody}`.trim(),
      };
    }

    const result = await readTestResponse(translateResp);
    const firstItem = Array.isArray(result) ? asRecord(result[0]) : null;
    const translations = firstItem?.translations;
    const firstTranslation = Array.isArray(translations) ? asRecord(translations[0]) : null;
    const translatedText = typeof firstTranslation?.text === "string" ? firstTranslation.text : "";

    return translationResult(translatedText);
  } catch (error: unknown) {
    if (isAbortError(error)) {
      return { success: false, code: "timeout" };
    }
    return { success: false, code: "network-error", detail: getErrorMessage(error) };
  }
}

async function testAI(
  service: string,
  config: TestConnectionConfig,
  signal: AbortSignal
): Promise<ConnectionTestResult> {
  try {
    let token = config.token[service] || "";
    let url = config.proxy[service] || urls[service];
    let currentModel = "gpt-3.5-turbo"; // 默认兜底
    let protocol: CustomProviderProtocol = service === services.claude ? "anthropic" : "openai";
    const customProvider = service.startsWith('custom_')
        ? config.customProviders?.find(p => p.id === service)
        : undefined;
    
    if (config.model && config.model[service]) {
        currentModel = config.model[service];
        if (currentModel === "自定义模型" && config.customModel && config.customModel[service]) {
            currentModel = config.customModel[service];
        }
    }

    if (customProvider) {
        token = customProvider.token || "";
        url = resolveCustomProviderEndpoint(customProvider);
        currentModel = customProvider.model === "自定义模型" ? customProvider.customModel : customProvider.model;
        protocol = getCustomProviderProtocol(customProvider);
    }

    // 除了 custom 以外，一般需要 token
    if (!token && !service.startsWith('custom_') && service !== services.newapi) {
      return { success: false, code: "missing-token" };
    }

    // Gemini 和 MiniMax 的地址由各自的翻译服务拼接，不在 urls 表中，这里需与实际翻译保持一致。
    const isGemini = service === services.gemini;
    const isMinimax = service === services.minimax;
    if (isGemini) {
      if (!config.model?.[service] || !currentModel.trim() || currentModel === "自定义模型") {
        return { success: false, code: "missing-model" };
      }
      url = config.proxy[service]
        || `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${token}`;
    } else if (isMinimax) {
      url = `https://api.minimax.chat/v1/text/${config.model?.[service] || "chatcompletion_v2"}`;
      currentModel = "MiniMax-Text-01";
    }

    if (!url) {
      return { success: false, code: "missing-url" };
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    
    if (protocol === "anthropic") {
      if (token) headers["x-api-key"] = token;
      headers["anthropic-version"] = "2023-06-01";
      headers["anthropic-dangerous-direct-browser-access"] = "true";
    } else if (token && !isGemini) {
      headers.Authorization = `Bearer ${token}`;
    }

    if (protocol === "openai" && service === services.openrouter) {
      headers["HTTP-Referer"] = "https://github.com/airhunter/OnlyTranslate";
      headers["X-Title"] = "OnlyTranslate";
    }

    const request = async (body: object): Promise<ConnectionTestResult> => {
      const resp = await fetchWithCustomProviderCompatibility(customProvider, url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal,
      });

      if (!resp.ok) {
        const errorBody = await resp.text();

        if (resp.status === 401) {
          return { success: false, code: "auth-failed" };
        }
        if (resp.status === 404) {
          return { success: false, code: "not-found" };
        }

        return {
          success: false,
          code: "request-failed",
          detail: `${resp.status} ${resp.statusText} ${errorBody}`.trim(),
        };
      }

      const result = asRecord(await readTestResponse(resp));
      let translatedText = "";
      // MiniMax 出错时仍返回 200，错误写在 base_resp 中。
      const baseResp = isMinimax ? asRecord(result?.base_resp) : null;
      if (baseResp?.status_code) {
        return {
          success: false,
          code: "request-failed",
          detail: `${baseResp.status_code} ${baseResp.status_msg || ""}`.trim(),
        };
      }
      if (isGemini) {
        const candidates = result?.candidates;
        const candidate = Array.isArray(candidates) ? asRecord(candidates[0]) : null;
        const parts = asRecord(candidate?.content)?.parts;
        translatedText = Array.isArray(parts)
          ? parts.map(asRecord)
            .filter(part => part?.thought !== true && typeof part?.text === "string")
            .map(part => part?.text)
            .join("")
          : "";
      } else if (protocol === "anthropic") {
        const content = result?.content;
        const textBlock = Array.isArray(content)
          ? content.map(asRecord).find(block => typeof block?.text === "string")
          : null;
        translatedText = typeof textBlock?.text === "string" ? textBlock.text : "";
      } else {
        const choices = result?.choices;
        const firstChoice = Array.isArray(choices) ? asRecord(choices[0]) : null;
        const message = asRecord(firstChoice?.message);
        translatedText = typeof message?.content === "string" ? message.content : "";
      }

      return translationResult(translatedText);
    };

    if (isIndexTranslateRequest(customProvider, url)) {
      if (!currentModel?.trim()) return { success: false, code: "missing-model" };
      return await testIndexTranslate(currentModel, request);
    }

    const systemPrompt = "你是一个专业的翻译器。请将用户的输入翻译为中文，且只能输出翻译结果，禁止输出任何拼音、解释或额外的英文字符。";
    if (isGemini) {
      return await request({
        generationConfig: resolveGeminiTranslationPolicy(currentModel, false),
        contents: [{ role: "user", parts: [{ text: "hello" }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
      });
    }

    const body = protocol === "anthropic"
      ? {
          model: currentModel,
          // 思考内容也计入输出额度，与实际翻译保持一致，避免额度用尽后拿不到译文。
          max_tokens: 4096,
          system: systemPrompt,
          messages: [{ role: "user", content: "hello" }],
        }
      : {
          model: currentModel || "gpt-3.5-turbo",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: "hello" },
          ],
          // 不限制输出长度：新版 OpenAI 模型拒绝 max_tokens，部分兼容接口又不认识 max_completion_tokens。
        };

    return await request(body);
  } catch (error: unknown) {
    if (isAbortError(error)) {
      return { success: false, code: "timeout" };
    }
    return { success: false, code: "network-error", detail: getErrorMessage(error) };
  }
}

// 用网页翻译的默认提示词检测语言和批量格式，避免只会回复「你好」的模型通过测试。
async function testIndexTranslate(
  model: string,
  request: (body: object) => Promise<ConnectionTestResult>
): Promise<ConnectionTestResult> {
  const translate = (prompt: RenderedTranslationPrompt, temperature: number) => request({
    model,
    temperature,
    messages: [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
  });
  const context = { scene: "webpage", title: "Colors" } as const;
  const single = await translate(renderTranslationPrompt("The apple is red.", "zh-Hans", context), 1);
  if (!single.success) return single;
  const text = single.translatedText;
  if (!/苹果|蘋果/.test(text) || !/[红紅]/.test(text)) {
    return { success: false, code: "invalid-translation" };
  }

  const origins = ["The sky is blue.", "The grass is green."];
  const batch = await translate(renderBatchTranslationPrompt(origins, "zh-Hans", context), 0.3);
  const invalidBatch = { success: false, code: "invalid-batch" } as const;
  if (!batch.success) return batch.code === "invalid-translation" ? invalidBatch : batch;
  try {
    const [sky, grass] = parseBatchTranslationContent(batch.translatedText, origins.length);
    if (!sky.includes("天") || !/[蓝藍]/.test(sky) || !grass.includes("草") || !/[绿綠]/.test(grass)) {
      return invalidBatch;
    }
  } catch {
    return invalidBatch;
  }
  return { ...single, batchVerified: true };
}

async function testDeepL(
  config: { token: Record<string, string>; proxy: Record<string, string> },
  signal: AbortSignal
): Promise<ConnectionTestResult> {
  try {
    const token = config.token[services.deepL];
    if (!token) {
      return { success: false, code: "missing-token" };
    }

    const url = config.proxy[services.deepL] || urls[services.deepL];

    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `DeepL-Auth-Key ${token}`,
      },
      body: JSON.stringify({
        text: ["hello"],
        target_lang: "ZH",
      }),
      signal,
    });

    if (!resp.ok) {
      const errorBody = await resp.text();
      
      if (resp.status === 401 || resp.status === 403) {
        return { success: false, code: "auth-failed" };
      }
      
      return {
        success: false,
        code: "request-failed",
        detail: `${resp.status} ${resp.statusText} ${errorBody}`.trim(),
      };
    }

    const result = asRecord(await readTestResponse(resp));
    const translations = result?.translations;
    const firstTranslation = Array.isArray(translations) ? asRecord(translations[0]) : null;
    const translatedText = typeof firstTranslation?.text === "string" ? firstTranslation.text : "";

    return translationResult(translatedText);
  } catch (error: unknown) {
    if (isAbortError(error)) {
      return { success: false, code: "timeout" };
    }
    return { success: false, code: "network-error", detail: getErrorMessage(error) };
  }
}
