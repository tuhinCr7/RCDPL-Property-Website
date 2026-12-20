import { Router } from 'express';
import { pool } from '../db.js';

const router = Router();
const LANGUAGES = new Set(['en', 'bn']);
const MAX_ITEMS = 100;
const MAX_TEXT_LENGTH = 2_000;
const MAX_TOTAL_LENGTH = 20_000;
const CACHE_LIMIT = 2_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 30;
const cache = new Map();
const requests = new Map();

router.post('/warm', async (req, res) => {
  const serviceUrl = process.env.TRANSLATION_SERVICE_URL;
  const serviceToken = process.env.TRANSLATION_INTERNAL_TOKEN;
  if (!serviceUrl || !serviceToken) return res.status(204).end();
  try {
    await fetch(`${serviceUrl.replace(/\/$/, '')}/warm`, {
      method: 'POST',
      headers: { 'X-Translation-Internal-Token': serviceToken },
      signal: AbortSignal.timeout(1_000),
    });
  } catch {
    // Warm-up is best-effort; translation requests still report real failures.
  }
  res.status(204).end();
});

function fail(res, status, message) {
  return res.status(status).json({ message, error: message });
}

function cacheKey(text, source, target) {
  return `${source}:${target}:${text}`;
}

function cacheTranslation(key, value) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}

function isRateLimited(ip) {
  const now = Date.now();
  const timestamps = (requests.get(ip) || []).filter((time) => now - time < RATE_WINDOW_MS);
  timestamps.push(now);
  requests.set(ip, timestamps);
  return timestamps.length > RATE_LIMIT;
}

async function readPersistentCache(items, source, target) {
  try {
    const { rows } = await pool.query(
      `SELECT source_text, translated_text FROM content_translations
       WHERE source_table = 'runtime' AND source_id = 0 AND source_field = 'text'
         AND target_language = $1 AND source_text = ANY($2::text[])`,
      [target, items]
    );
    return new Map(rows.map((row) => [row.source_text, row.translated_text]));
  } catch (error) {
    // The migration is intentionally optional during rolling deployment.
    console.warn('Translation cache database unavailable:', error.message);
    return new Map();
  }
}

async function writePersistentCache(entries, source, target) {
  if (!entries.length) return;
  try {
    await Promise.all(entries.map(({ text, translation }) => pool.query(
      `INSERT INTO content_translations
         (source_table, source_id, source_field, source_text, target_language, translated_text, model_name, model_version)
       VALUES ('runtime', 0, 'text', $1, $2, $3, 'local-transformers', '1')
       ON CONFLICT (source_table, source_id, source_field, source_text, target_language)
       DO UPDATE SET translated_text = EXCLUDED.translated_text, model_name = EXCLUDED.model_name,
                     model_version = EXCLUDED.model_version, updated_at = NOW()`,
      [text, target, translation]
    )));
  } catch (error) {
    console.warn('Translation cache database write failed:', error.message);
  }
}

router.post('/translate', async (req, res) => {
  const { text, contents, source, target } = req.body || {};
  const items = text === undefined ? contents : [text];
  const sourceLanguage = source || req.body?.sourceLanguageCode;
  const targetLanguage = target || req.body?.targetLanguageCode;

  if (!LANGUAGES.has(sourceLanguage) || !LANGUAGES.has(targetLanguage) || sourceLanguage === targetLanguage) {
    return fail(res, 400, 'source and target must be different supported languages: en or bn');
  }
  if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS ||
      items.some((item) => typeof item !== 'string' || !item.trim() || item.length > MAX_TEXT_LENGTH) ||
      items.reduce((total, item) => total + (typeof item === 'string' ? item.length : 0), 0) > MAX_TOTAL_LENGTH) {
    return fail(res, 400, `Provide 1-${MAX_ITEMS} non-empty text values, each at most ${MAX_TEXT_LENGTH} characters`);
  }
  if (isRateLimited(req.ip)) return fail(res, 429, 'Too many translation requests. Please try again shortly.');

  const serviceUrl = process.env.TRANSLATION_SERVICE_URL;
  const serviceToken = process.env.TRANSLATION_INTERNAL_TOKEN;
  if (!serviceUrl || !serviceToken) return fail(res, 503, 'Local translation service is not configured');

  const translated = new Array(items.length);
  const pending = [];
  const uncached = [];
  items.forEach((item, index) => {
    const key = cacheKey(item, sourceLanguage, targetLanguage);
    if (cache.has(key)) translated[index] = cache.get(key);
    else uncached.push({ item, index, key });
  });

  try {
    if (uncached.length) {
      const persistentCache = await readPersistentCache(uncached.map(({ item }) => item), sourceLanguage, targetLanguage);
      uncached.forEach((entry) => {
        const value = persistentCache.get(entry.item);
        if (value !== undefined) {
          translated[entry.index] = value;
          cacheTranslation(entry.key, value);
        } else {
          pending.push(entry);
        }
      });
    }
    if (pending.length) {
      const response = await fetch(`${serviceUrl.replace(/\/$/, '')}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Translation-Internal-Token': serviceToken },
        body: JSON.stringify({ texts: pending.map(({ item }) => item), source: sourceLanguage, target: targetLanguage }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`translation service returned ${response.status}`);
      const body = await response.json();
      if (!Array.isArray(body.translations) || body.translations.length !== pending.length) throw new Error('translation service returned an invalid response');
      const persisted = body.translations.map((value, index) => {
        translated[pending[index].index] = value;
        cacheTranslation(pending[index].key, value);
        return { text: pending[index].item, translation: value };
      });
      await writePersistentCache(persisted, sourceLanguage, targetLanguage);
    }
    return res.json(text === undefined
      ? { translations: translated, source: sourceLanguage, target: targetLanguage }
      : { translatedText: translated[0], source: sourceLanguage, target: targetLanguage });
  } catch (error) {
    console.error('Local translation service error:', error.message);
    return fail(res, 503, 'Translation is temporarily unavailable; English content remains available.');
  }
});

export default router;
