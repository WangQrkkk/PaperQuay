import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');
const { createAiCommands } = require('../electron/backend/aiCommands.cjs');
const { createMineruCommands } = require('../electron/backend/mineruCommands.cjs');

test('self-hosted MinerU uploads a PDF without credentials and extracts the ZIP', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'paperquay-mineru-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const pdfPath = path.join(dir, 'paper.pdf');
  await writeFile(pdfPath, '%PDF-1.7');
  const archive = new AdmZip();
  archive.addFile('paper/paper_content_list_v2.json', Buffer.from('[[]]'));
  archive.addFile('paper/paper.md', Buffer.from('Parsed text'));
  archive.addFile('paper/images/figure.png', Buffer.from('figure'));

  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:8000/file_parse');
    assert.equal(init.method, 'POST');
    assert.equal(new Headers(init.headers).has('authorization'), false);
    assert.equal(init.body.get('response_format_zip'), 'true');
    assert.equal(init.body.get('return_content_list'), 'true');
    assert.equal(init.body.get('parse_method'), 'ocr');
    assert.equal(await init.body.get('files').text(), '%PDF-1.7');
    return new Response(new Uint8Array(archive.toBuffer()), {
      headers: { 'content-type': 'application/zip' },
    });
  });

  const commands = createMineruCommands({ appPaths: { mineruCacheDir: dir } });
  const result = await commands.run_mineru_cloud_parse({
    options: { apiBaseUrl: 'http://127.0.0.1:8000/', pdfPath, isOcr: true },
  });
  assert.equal(result.contentJsonText, '[[]]');
  assert.equal(result.markdownText, 'Parsed text');
  assert.equal(await readFile(path.join(result.assetRootDir, 'paper', 'images', 'figure.png'), 'utf8'), 'figure');

  await assert.rejects(
    commands.run_mineru_cloud_parse({ options: { pdfPath } }),
    /Token is required/,
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test('Qwen-MT sends one source message per block and specifies the translation languages', async (t) => {
  const sentTexts: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions');
    const request = JSON.parse(init.body);
    const text = request.messages[0].content;
    sentTexts.push(text);
    assert.deepEqual(request, {
      model: 'qwen-mt-plus',
      messages: [{ role: 'user', content: text }],
      translation_options: { source_lang: 'English', target_lang: 'Chinese' },
    });
    return Response.json({ choices: [{ message: { content: '译文' } }] });
  });

  const commands = createAiCommands({});
  const options = {
    model: 'qwen-mt-plus',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: 'test-key',
    apiMode: 'responses',
    temperature: 0.2,
    reasoningEffort: 'low',
    sourceLanguage: 'English',
    targetLanguage: 'Chinese',
  };
  assert.equal(await commands.translate_text_openai_compatible({
    options: { ...options, text: 'Selected sentence' },
  }), '译文');
  assert.deepEqual(await commands.translate_blocks_openai_compatible({
    options: {
      ...options,
      blocks: [{ blockId: 'a', text: 'First block' }, { blockId: 'b', text: 'Second block' }],
    },
  }), [{ blockId: 'a', translatedText: '译文' }, { blockId: 'b', translatedText: '译文' }]);
  assert.deepEqual(sentTexts, ['Selected sentence', 'First block', 'Second block']);
});
