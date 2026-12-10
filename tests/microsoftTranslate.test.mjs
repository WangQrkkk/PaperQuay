import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  chunkTextsForMicrosoftTranslate,
  protectAcademicSyntax,
  resolveMicrosoftLanguageCode,
  restoreAcademicSyntax,
  translateBlocksMicrosoftFree,
  translateTextMicrosoftFree,
} = require('../electron/backend/microsoftTranslate.cjs');

test('resolveMicrosoftLanguageCode maps PaperQuay language labels to BCP-47 codes', () => {
  assert.equal(resolveMicrosoftLanguageCode('auto', ''), '');
  assert.equal(resolveMicrosoftLanguageCode('English'), 'en');
  assert.equal(resolveMicrosoftLanguageCode('Chinese'), 'zh-Hans');
  assert.equal(resolveMicrosoftLanguageCode('Traditional Chinese'), 'zh-Hant');
  assert.equal(resolveMicrosoftLanguageCode('Japanese'), 'ja');
  assert.equal(resolveMicrosoftLanguageCode('German'), 'de');
  assert.equal(resolveMicrosoftLanguageCode('fr'), 'fr');
});

test('protectAcademicSyntax and restoreAcademicSyntax preserve inline/display math and code', () => {
  const original = 'The loss $L(\\theta) = \\sum x_i$ and block $$E = mc^2$$ use `AdamW`.';
  const { maskedText, tokens } = protectAcademicSyntax(original);

  assert.equal(tokens.length, 3);
  assert.equal(maskedText.includes('$'), false);
  assert.equal(maskedText.includes('`AdamW`'), false);

  const simulatedTranslated = maskedText
    .replace('The loss ', '损失函数 ')
    .replace(' and block ', ' 以及公式 ')
    .replace(' use ', ' 使用 ');
  const restored = restoreAcademicSyntax(simulatedTranslated, tokens);

  assert.equal(restored, '损失函数 $L(\\theta) = \\sum x_i$ 以及公式 $$E = mc^2$$ 使用 `AdamW`.');
});

test('chunkTextsForMicrosoftTranslate splits batches by char budget and item cap', () => {
  const batches = chunkTextsForMicrosoftTranslate(['aaaa', 'bbbb', 'cccc', 'dddd'], 9, 2);
  assert.deepEqual(batches, [['aaaa', 'bbbb'], ['cccc', 'dddd']]);
});

test('translateTextMicrosoftFree calls Edge translatetext API and restores formulas', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return {
      ok: true,
      status: 200,
      async json() {
        return calls[calls.length - 1].body.map((text) => ({
          translations: [{ text: text.replace('Hello', '你好'), to: 'zh-Hans' }],
        }));
      },
    };
  };

  const result = await translateTextMicrosoftFree({
    text: 'Hello $x^2 + 1$',
    sourceLanguage: 'English',
    targetLanguage: 'Chinese',
    fetchImpl: fakeFetch,
  });

  assert.equal(result, '你好 $x^2 + 1$');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /from=en/);
  assert.match(calls[0].url, /to=zh-Hans/);
});

test('translateBlocksMicrosoftFree omits from parameter for auto detect and maps blockIds', async () => {
  let capturedUrl = '';
  const fakeFetch = async (url, init) => {
    capturedUrl = url;
    const body = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return body.map((text) => ({
          translations: [{ text: `译:${text}`, to: 'zh-Hans' }],
        }));
      },
    };
  };

  const outputs = await translateBlocksMicrosoftFree({
    blocks: [
      { blockId: 'b1', text: 'First block' },
      { blockId: 'b2', text: 'Second block' },
    ],
    sourceLanguage: 'auto',
    targetLanguage: 'Chinese',
    fetchImpl: fakeFetch,
  });

  assert.equal(capturedUrl.includes('from='), false);
  assert.deepEqual(outputs, [
    { blockId: 'b1', translatedText: '译:First block' },
    { blockId: 'b2', translatedText: '译:Second block' },
  ]);
});
