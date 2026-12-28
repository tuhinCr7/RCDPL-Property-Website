import { useEffect, useRef, useState } from 'react';
import api from '../api';
import { useLanguage } from '../context/LanguageContext';

const EXCLUDED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);
const TRANSLATABLE_ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'];
const SHORT_BATCH_SIZE = 20;
const LONG_BATCH_SIZE = 5;
const LONG_TEXT_THRESHOLD = 160;
const CACHE_KEY = 'rcpdl-bangla-translations-v1';
const HAS_LATIN = /[A-Za-z]/;

const readCache = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed).filter(
        ([k, v]) => HAS_LATIN.test(k) && typeof v === 'string' && v.trim(),
      );
      return new Map(entries);
    }
  } catch { /* Cache is optional. */ }
  return new Map();
};

const writeCache = (cache) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(cache)));
  } catch { /* Cache is optional. */ }
};

const shouldTranslate = (value) => HAS_LATIN.test(value || '');
const isExcluded = (element) =>
  !element ||
  EXCLUDED_TAGS.has(element.tagName) ||
  Boolean(element.closest('[data-no-translate], [contenteditable="true"]'));

function makeBatches(texts) {
  const short = [];
  const long = [];
  texts.forEach((text) => {
    if (text.length > LONG_TEXT_THRESHOLD) long.push(text);
    else short.push(text);
  });
  // Sorting by length keeps padding tight inside each model micro-batch.
  short.sort((a, b) => a.length - b.length);
  long.sort((a, b) => a.length - b.length);

  const batches = [];
  for (let i = 0; i < short.length; i += SHORT_BATCH_SIZE) {
    batches.push(short.slice(i, i + SHORT_BATCH_SIZE));
  }
  for (let i = 0; i < long.length; i += LONG_BATCH_SIZE) {
    batches.push(long.slice(i, i + LONG_BATCH_SIZE));
  }
  return batches;
}

/**
 * Translates the rendered application instead of maintaining a second copy of
 * every page. This includes text introduced after API requests (projects,
 * plots, leads, and other PostgreSQL-backed data). Each record tracks both its
 * original English string and the exact translated value written to the DOM so
 * switching back to English is instant and never overwrites React updates.
 */
export default function WebsiteTranslator() {
  const { language } = useLanguage();
  const originals = useRef(new Map());
  const textKeys = useRef(new WeakMap());
  const attributeKeys = useRef(new WeakMap());
  const requestId = useRef(0);
  const observer = useRef(null);
  const timer = useRef(null);
  const abortController = useRef(null);
  const translationCache = useRef(readCache());
  const [notice, setNotice] = useState('');

  // Start loading the local model while the visitor reads the page instead of
  // waiting until they press the language switch.
  useEffect(() => {
    // API call: POST /api/translation/warm -> server/routes/translation.js; start loading the translation model in the background.
    api.post('/translation/warm').catch(() => {});
  }, []);

  const restoreEnglish = () => {
    requestId.current += 1;
    observer.current?.disconnect();
    clearTimeout(timer.current);
    abortController.current?.abort();
    abortController.current = null;

    originals.current.forEach((record, key) => {
      if (record.applied === undefined) return;
      if (key.kind === 'text' && key.node.isConnected && key.node.nodeValue === record.applied) {
        key.node.nodeValue = record.original;
      }
      if (
        key.kind === 'attribute' &&
        key.element.isConnected &&
        key.element.getAttribute(key.name) === record.applied
      ) {
        key.element.setAttribute(key.name, record.original);
      }
    });
    originals.current.clear();
    textKeys.current = new WeakMap();
    attributeKeys.current = new WeakMap();
    setNotice('');
  };

  useEffect(() => {
    if (language === 'en') {
      restoreEnglish();
      return undefined;
    }

    const id = ++requestId.current;
    const controller = new AbortController();
    abortController.current = controller;
    let translating = false;
    let needsRescan = false;

    const forgetTextNode = (node) => {
      const existingKey = textKeys.current.get(node);
      if (existingKey) {
        originals.current.delete(existingKey);
        textKeys.current.delete(node);
      }
    };

    const forgetAttribute = (element, name) => {
      const saved = attributeKeys.current.get(element);
      const existingKey = saved?.get(name);
      if (existingKey) {
        originals.current.delete(existingKey);
        saved.delete(name);
      }
    };

    const applyEntry = (entry, translatedText) => {
      if (id !== requestId.current) return;
      const record = originals.current.get(entry.key);
      if (!record) return;
      if (entry.key.kind === 'text') {
        const { node } = entry.key;
        if (!node.isConnected || node.nodeValue !== record.original) return;
        const leading = record.original.match(/^\s*/)?.[0] || '';
        const trailing = record.original.match(/\s*$/)?.[0] || '';
        const nextValue = `${leading}${translatedText}${trailing}`;
        record.applied = nextValue;
        node.nodeValue = nextValue;
      } else {
        const { element, name } = entry.key;
        if (!element.isConnected || element.getAttribute(name) !== record.original) return;
        record.applied = translatedText;
        element.setAttribute(name, translatedText);
      }
    };

    const collect = () => {
      const entries = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (isExcluded(node.parentElement)) continue;
        const current = node.nodeValue;
        const existingKey = textKeys.current.get(node);
        if (existingKey) {
          const record = originals.current.get(existingKey);
          // Re-collect if React replaced this text node's value with new text.
          if (record && (current === record.original || current === record.applied)) continue;
          forgetTextNode(node);
        }
        if (!shouldTranslate(current)) continue;
        const key = { kind: 'text', node };
        textKeys.current.set(node, key);
        originals.current.set(key, { original: current, applied: undefined });
        entries.push({ key, text: current.trim() });
      }

      document.querySelectorAll('*').forEach((element) => {
        if (isExcluded(element)) return;
        TRANSLATABLE_ATTRIBUTES.forEach((name) => {
          const current = element.getAttribute(name);
          if (current === null) return;
          let savedAttributes = attributeKeys.current.get(element);
          const existingKey = savedAttributes?.get(name);
          if (existingKey) {
            const record = originals.current.get(existingKey);
            if (record && (current === record.original || current === record.applied)) return;
            forgetAttribute(element, name);
          }
          if (!shouldTranslate(current)) return;
          const key = { kind: 'attribute', element, name };
          if (!savedAttributes) {
            savedAttributes = new Map();
            attributeKeys.current.set(element, savedAttributes);
          }
          savedAttributes.set(name, key);
          originals.current.set(key, { original: current, applied: undefined });
          entries.push({ key, text: current.trim() });
        });
      });
      return entries;
    };

    const releaseEntries = (entries) => {
      entries.forEach((entry) => {
        if (entry.key.kind === 'text') forgetTextNode(entry.key.node);
        else forgetAttribute(entry.key.element, entry.key.name);
      });
    };

    const translatePending = async () => {
      if (id !== requestId.current) return;
      if (translating) {
        needsRescan = true;
        return;
      }

      const entries = collect();
      if (!entries.length) return;

      const grouped = new Map();
      entries.forEach((entry) => {
        const cached = translationCache.current.get(entry.text);
        if (cached !== undefined) {
          applyEntry(entry, cached);
          return;
        }
        const list = grouped.get(entry.text);
        if (list) list.push(entry);
        else grouped.set(entry.text, [entry]);
      });

      if (!grouped.size) return;

      translating = true;
      const batches = makeBatches(Array.from(grouped.keys()));
      let failed = false;

      try {
        for (const batch of batches) {
          if (id !== requestId.current) return;
          try {
            // API call: POST /api/translation/translate -> server/routes/translation.js; translate a batch via the private FastAPI service.
            const response = await api.post(
              '/translation/translate',
              { contents: batch, target: 'bn', source: 'en' },
              { signal: controller.signal },
            );
            if (id !== requestId.current) return;
            response.data.translations.forEach((value, index) => {
              const sourceText = batch[index];
              translationCache.current.set(sourceText, value);
              (grouped.get(sourceText) || []).forEach((entry) => applyEntry(entry, value));
            });
            writeCache(translationCache.current);
          } catch (error) {
            if (error.code === 'ERR_CANCELED' || id !== requestId.current) return;
            failed = true;
            batch.forEach((sourceText) => releaseEntries(grouped.get(sourceText) || []));
            setNotice(error.response?.data?.message || 'Translation is unavailable. Please try again.');
          }
        }
        if (!failed && id === requestId.current) setNotice('');
      } finally {
        translating = false;
        if (needsRescan && id === requestId.current) {
          needsRescan = false;
          schedule();
        }
      }
    };

    const schedule = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(translatePending, 40);
    };

    observer.current = new MutationObserver(schedule);
    observer.current.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: TRANSLATABLE_ATTRIBUTES,
    });
    schedule();

    return () => {
      observer.current?.disconnect();
      clearTimeout(timer.current);
      controller.abort();
      if (abortController.current === controller) abortController.current = null;
    };
  }, [language]);

  return notice ? <div className="translation-notice" role="status">{notice}</div> : null;
}
