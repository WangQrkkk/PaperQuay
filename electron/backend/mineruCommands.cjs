const fsp = require('node:fs/promises');
const path = require('node:path');
const {
  MINERU_API_BASE,
  cleanString,
  ensureFile,
  fileNameFromPath,
  hashBytes,
  id,
  now,
  readRequestJson,
  readZipWithAdm,
} = require('./utils.cjs');

function parseMineruBaseUrl(apiBaseUrl) {
  let base;
  try {
    base = new URL(apiBaseUrl);
  } catch {
    throw new Error('Enter a valid MinerU HTTP(S) base URL');
  }
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('Enter a valid MinerU HTTP(S) base URL');
  }
  return base;
}

async function runLocalMineruParse(options, appPaths, baseUrl, pdfPath, fileName) {
  const base = baseUrl.href.replace(/\/+$/, '').replace(/\/file_parse$/, '');
  const timeoutSecs = Math.max(1, options.timeoutSecs ?? 900);
  const signal = AbortSignal.timeout(timeoutSecs * 1000);
  const pdf = new Blob([await fsp.readFile(pdfPath)], { type: 'application/pdf' });
  const form = new FormData();
  form.append('files', pdf, fileName);
  form.append('backend', 'pipeline');
  form.append('parse_method', options.isOcr ? 'ocr' : 'auto');
  form.append('lang_list', options.language || 'ch');
  form.append('formula_enable', String(options.enableFormula !== false));
  form.append('table_enable', String(options.enableTable !== false));
  form.append('return_md', 'true');
  form.append('return_middle_json', 'true');
  form.append('return_content_list', 'true');
  form.append('return_images', 'true');
  form.append('response_format_zip', 'true');

  const response = await fetch(`${base}/file_parse`, {
    method: 'POST',
    body: form,
    signal,
    redirect: 'error',
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Local MinerU /file_parse HTTP ${response.status}: ${detail || response.statusText}`);
  }

  const zip = Buffer.from(await response.arrayBuffer());
  if (zip[0] !== 0x50 || zip[1] !== 0x4b) {
    throw new Error('Local MinerU did not return the requested ZIP archive');
  }
  const dataId = id('mineru-local');
  const extractDir = options.extractDir || path.join(
    appPaths.mineruCacheDir,
    `${path.parse(fileName).name}-${dataId}`,
  );
  return {
    batchId: response.headers.get('x-mineru-task-id') || dataId,
    dataId,
    fileName,
    state: 'done',
    fullZipUrl: '',
    ...(await readZipWithAdm(zip, extractDir)),
  };
}

function createMineruCommands(context) {
  const { appPaths } = context;

  return {
    async run_mineru_cloud_parse({ options }) {
      const token = cleanString(options.apiToken);
      const customApiBaseUrl = cleanString(options.apiBaseUrl).replace(/\/+$/, '');
      const apiBaseUrl = customApiBaseUrl || MINERU_API_BASE;

      const pdfPath = options.pdfPath;
      await ensureFile(pdfPath);

      const fileName = fileNameFromPath(pdfPath);
      const baseUrl = parseMineruBaseUrl(apiBaseUrl);
      const cloudApi = baseUrl.hostname === 'mineru.net' || baseUrl.hostname.endsWith('.mineru.net') ||
        /\/api\/v4\/?$/.test(baseUrl.pathname);
      if (!cloudApi) {
        return runLocalMineruParse(options, appPaths, baseUrl, pdfPath, fileName);
      }

      if (!token) throw new Error('MinerU API Token is required for the cloud API');

      const dataId = `paper_reader_${now()}`;
      const uploadUrlEndpoint = `${apiBaseUrl}/file-urls/batch?enable_formula=${options.enableFormula !== false}&enable_table=${options.enableTable !== false}&language=${encodeURIComponent(options.language || 'ch')}`;
      const uploadEnvelope = await readRequestJson(await fetch(uploadUrlEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          files: [{ name: fileName, data_id: dataId }],
          model_version: options.modelVersion || 'vlm',
          is_ocr: options.isOcr === true,
        }),
      }), 'MinerU upload URL');

      if (uploadEnvelope.code !== 0) {
        throw new Error(uploadEnvelope.msg || uploadEnvelope.message || 'MinerU upload URL failed');
      }

      const batchId = uploadEnvelope.data?.batch_id;
      const uploadUrl = uploadEnvelope.data?.file_urls?.[0];
      if (!batchId || !uploadUrl) throw new Error('MinerU did not return an upload URL');

      const putResponse = await fetch(uploadUrl, { method: 'PUT', body: await fsp.readFile(pdfPath) });
      if (!putResponse.ok) throw new Error(`MinerU PDF upload failed: HTTP ${putResponse.status}`);

      const timeoutAt = Date.now() + (options.timeoutSecs ?? 900) * 1000;
      const intervalMs = Math.max(1, options.pollIntervalSecs ?? 5) * 1000;
      let finalResult = null;

      while (Date.now() < timeoutAt) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
        const statusEnvelope = await readRequestJson(await fetch(`${apiBaseUrl}/extract-results/batch/${batchId}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: '*/*' },
        }), 'MinerU status');

        if (statusEnvelope.code !== 0) {
          throw new Error(statusEnvelope.msg || statusEnvelope.message || 'MinerU status failed');
        }

        const results = Array.isArray(statusEnvelope.data?.extract_result)
          ? statusEnvelope.data.extract_result
          : [statusEnvelope.data?.extract_result].filter(Boolean);
        const current = results.find((item) => item.data_id === dataId || item.file_name === fileName) ?? results[0];
        if (!current) continue;

        if (current.state === 'done') {
          finalResult = current;
          break;
        }

        if (current.state === 'failed') {
          throw new Error(current.err_msg || 'MinerU parse failed');
        }
      }

      if (!finalResult?.full_zip_url) {
        throw new Error(`MinerU parse timed out or missed full_zip_url: ${batchId}`);
      }

      const zipResponse = await fetch(finalResult.full_zip_url);
      if (!zipResponse.ok) throw new Error(`MinerU zip download failed: HTTP ${zipResponse.status}`);

      const extractDir = options.extractDir || path.join(
        appPaths.mineruCacheDir,
        `${path.basename(fileName, '.pdf')}-${hashBytes(Buffer.from(dataId)).slice(0, 8)}`,
      );
      const extracted = await readZipWithAdm(Buffer.from(await zipResponse.arrayBuffer()), extractDir);

      return {
        batchId,
        dataId,
        fileName,
        state: finalResult.state,
        fullZipUrl: finalResult.full_zip_url,
        ...extracted,
      };
    },
  };
}

module.exports = { createMineruCommands };
