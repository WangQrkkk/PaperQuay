const MICROSOFT_EDGE_TRANSLATE_ENDPOINT = 'https://edge.microsoft.com/translate/translatetext';
const MICROSOFT_EDGE_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

const DEFAULT_MAX_BATCH_CHARS = 3500;
const DEFAULT_MAX_BATCH_ITEMS = 25;
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_RETRY_ATTEMPTS = 2;

const LANGUAGE_CODE_MAP = {
  auto: '',
  'auto-detect': '',
  english: 'en',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en',
  chinese: 'zh-Hans',
  'simplified chinese': 'zh-Hans',
  'zh': 'zh-Hans',
  'zh-cn': 'zh-Hans',
  'zh-hans': 'zh-Hans',
  'zh-chs': 'zh-Hans',
  'traditional chinese': 'zh-Hant',
  'zh-tw': 'zh-Hant',
  'zh-hk': 'zh-Hant',
  'zh-hant': 'zh-Hant',
  'zh-cht': 'zh-Hant',
  japanese: 'ja',
  ja: 'ja',
  korean: 'ko',
  ko: 'ko',
  french: 'fr',
  fr: 'fr',
  german: 'de',
  deutsch: 'de',
  de: 'de',
  spanish: 'es',
  es: 'es',
  russian: 'ru',
  ru: 'ru',
  portuguese: 'pt',
  pt: 'pt',
  italian: 'it',
  it: 'it',
};

function resolveMicrosoftLanguageCode(language, fallback = 'zh-Hans') {
  const normalized = String(language ?? '').trim();
  if (!normalized) {
    return fallback;
  }

  const lower = normalized.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(LANGUAGE_CODE_MAP, lower)) {
    return LANGUAGE_CODE_MAP[lower];
  }

  if (/^[a-z]{2,3}(-[a-zA-Z]{2,4})?$/.test(normalized)) {
    return normalized;
  }

  return fallback;
}

const ACADEMIC_PROTECT_PATTERN =
  /```[\s\S]*?```|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|`[^`\n]+`|\$(?!\s)([^$\n]+?)(?<!\s)\$/g;

function protectAcademicSyntax(text) {
  const tokens = [];
  const maskedText = String(text ?? '').replace(ACADEMIC_PROTECT_PATTERN, (match) => {
    const index = tokens.length;
    tokens.push(match);
    return `PQMATH${index}PQ`;
  });

  return { maskedText, tokens };
}

function restoreAcademicSyntax(translatedText, tokens) {
  if (!tokens || tokens.length === 0) {
    return String(translatedText ?? '');
  }

  return String(translatedText ?? '').replace(/PQMATH\s*(\d+)\s*PQ/gi, (full, rawIndex) => {
    const index = Number(rawIndex);
    return Number.isInteger(index) && index >= 0 && index < tokens.length ? tokens[index] : full;
  });
}

function splitOversizedText(text, maxChars) {
  if (text.length <= maxChars) {
    return [text];
  }

  const chunks = [];
  const paragraphs = text.split(/(\n\s*\n|\n)/);
  let current = '';

  for (const part of paragraphs) {
    if (!part) continue;
    if (current.length + part.length <= maxChars) {
      current += part;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = '';
    }

    if (part.length <= maxChars) {
      current = part;
      continue;
    }

    // Hard-split extremely long single paragraph on sentence boundary or maxChars
    let remaining = part;
    while (remaining.length > maxChars) {
      let splitAt = remaining.lastIndexOf('. ', maxChars);
      if (splitAt < Math.floor(maxChars * 0.4)) {
        splitAt = remaining.lastIndexOf(' ', maxChars);
      }
      if (splitAt < Math.floor(maxChars * 0.4)) {
        splitAt = maxChars;
      } else {
        splitAt += 1;
      }
      chunks.push(remaining.slice(0, splitAt));
      remaining = remaining.slice(splitAt);
    }
    if (remaining) {
      current = remaining;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function chunkTextsForMicrosoftTranslate(
  texts,
  maxChars = DEFAULT_MAX_BATCH_CHARS,
  maxItems = DEFAULT_MAX_BATCH_ITEMS,
) {
  const batches = [];
  let currentBatch = [];
  let currentChars = 0;

  for (const text of texts) {
    const len = text.length;
    if (
      currentBatch.length > 0 &&
      (currentBatch.length >= maxItems || currentChars + len > maxChars)
    ) {
      batches.push(currentBatch);
      currentBatch = [];
      currentChars = 0;
    }

    currentBatch.push(text);
    currentChars += len;
  }

  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  return batches;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestMicrosoftEdgeBatch({
  texts,
  fromCode,
  toCode,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('当前运行时缺少 fetch 接口，无法调用微软免费翻译。');
  }

  const params = new URLSearchParams();
  if (fromCode) {
    params.set('from', fromCode);
  }
  params.set('to', toCode);
  params.set('isEnterpriseClient', 'false');

  const url = `${MICROSOFT_EDGE_TRANSLATE_ENDPOINT}?${params.toString()}`;
  let lastError = null;

  for (let attempt = 0; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': MICROSOFT_EDGE_USER_AGENT,
        },
        body: JSON.stringify(texts),
        signal: controller?.signal,
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        const retriable = response.status === 429 || response.status >= 500;
        const err = new Error(
          `微软免费翻译请求失败（HTTP ${response.status}）${bodyText ? `: ${bodyText.slice(0, 160)}` : ''}`,
        );
        if (retriable && attempt < MAX_RETRY_ATTEMPTS) {
          lastError = err;
          await sleep(450 * (attempt + 1));
          continue;
        }
        throw err;
      }

      const payload = await response.json();
      if (!Array.isArray(payload) || payload.length !== texts.length) {
        throw new Error('微软免费翻译返回结构异常，未能匹配输入段落数量。');
      }

      return payload.map((entry) => {
        const translated = entry?.translations?.[0]?.text;
        return typeof translated === 'string' ? translated : '';
      });
    } catch (error) {
      const isAbort = error && typeof error === 'object' && error.name === 'AbortError';
      lastError = isAbort
        ? new Error('微软免费翻译请求超时，请检查网络连接后重试。')
        : error;

      if (attempt < MAX_RETRY_ATTEMPTS) {
        await sleep(450 * (attempt + 1));
        continue;
      }
      throw lastError;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  throw lastError ?? new Error('微软免费翻译请求失败。');
}

async function translateTextsMicrosoftFree({
  texts,
  sourceLanguage = 'auto',
  targetLanguage = 'Chinese',
  fetchImpl = globalThis.fetch,
  maxBatchChars = DEFAULT_MAX_BATCH_CHARS,
  maxBatchItems = DEFAULT_MAX_BATCH_ITEMS,
}) {
  const normalizedInputs = Array.isArray(texts) ? texts.map((item) => String(item ?? '')) : [];
  if (normalizedInputs.length === 0) {
    return [];
  }

  const fromCode = resolveMicrosoftLanguageCode(sourceLanguage, '');
  const toCode = resolveMicrosoftLanguageCode(targetLanguage, 'zh-Hans') || 'zh-Hans';

  // Protect LaTeX/code and split oversized paragraphs while remembering original indices
  const flatSegments = [];
  const itemSegmentMeta = normalizedInputs.map((raw) => {
    if (!raw.trim()) {
      return { empty: true, raw, start: 0, count: 0, tokens: [] };
    }
    const { maskedText, tokens } = protectAcademicSyntax(raw);
    const parts = splitOversizedText(maskedText, maxBatchChars);
    const start = flatSegments.length;
    for (const part of parts) {
      flatSegments.push(part);
    }
    return { empty: false, raw, start, count: parts.length, tokens };
  });

  if (flatSegments.length === 0) {
    return normalizedInputs.map(() => '');
  }

  const batches = chunkTextsForMicrosoftTranslate(flatSegments, maxBatchChars, maxBatchItems);
  const translatedFlatSegments = [];

  for (const batch of batches) {
    const translatedBatch = await requestMicrosoftEdgeBatch({
      texts: batch,
      fromCode,
      toCode,
      fetchImpl,
    });
    translatedFlatSegments.push(...translatedBatch);
  }

  return itemSegmentMeta.map((meta) => {
    if (meta.empty) {
      return '';
    }
    const joined = translatedFlatSegments
      .slice(meta.start, meta.start + meta.count)
      .join('');
    return restoreAcademicSyntax(joined, meta.tokens).trim();
  });
}

async function translateTextMicrosoftFree({
  text,
  sourceLanguage = 'auto',
  targetLanguage = 'Chinese',
  fetchImpl = globalThis.fetch,
}) {
  const [translated = ''] = await translateTextsMicrosoftFree({
    texts: [text],
    sourceLanguage,
    targetLanguage,
    fetchImpl,
  });
  return translated;
}

async function translateBlocksMicrosoftFree({
  blocks,
  sourceLanguage = 'auto',
  targetLanguage = 'Chinese',
  fetchImpl = globalThis.fetch,
}) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (list.length === 0) {
    return [];
  }

  const translatedTexts = await translateTextsMicrosoftFree({
    texts: list.map((block) => block.text ?? ''),
    sourceLanguage,
    targetLanguage,
    fetchImpl,
  });

  return list.map((block, index) => ({
    blockId: block.blockId,
    translatedText: translatedTexts[index] ?? '',
  }));
}

module.exports = {
  MICROSOFT_EDGE_TRANSLATE_ENDPOINT,
  chunkTextsForMicrosoftTranslate,
  protectAcademicSyntax,
  resolveMicrosoftLanguageCode,
  restoreAcademicSyntax,
  splitOversizedText,
  translateBlocksMicrosoftFree,
  translateTextMicrosoftFree,
  translateTextsMicrosoftFree,
};
