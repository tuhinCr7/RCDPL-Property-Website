import { useEffect, useRef, useState } from 'react';
import api from '../api';
import { useLanguage } from '../context/LanguageContext';

const EXCLUDED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);
const TRANSLATABLE_ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'];
const BATCH_SIZE = 75;
const CACHE_KEY = 'rcpdl-bangla-translations-v1';

const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; }
};
const writeCache = (cache) => {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* Cache is optional. */ }
};

const hasMeaningfulText = (value) => /[\p{L}]/u.test(value || '');
const isExcluded = (element) => !element || EXCLUDED_TAGS.has(element.tagName) ||
  element.closest('[data-no-translate], [contenteditable="true"]');

/**
 * Translates the rendered application instead of maintaining a second copy of
 * every page. This includes text introduced after API requests (projects,
 * plots, leads, and other PostgreSQL-backed data). The original DOM values are
 * retained locally, so changing back to English never makes a reverse API call.
 */
export default function WebsiteTranslator() {
  const { language } = useLanguage();
  const originals = useRef(new Map());
  const textKeys = useRef(new WeakMap());
  const attributeKeys = useRef(new WeakMap());
  const requestId = useRef(0);
  const observer = useRef(null);
  const timer = useRef(null);
  const translationCache = useRef(readCache());
  const [notice, setNotice] = useState('');

  const remember = (key, value) => {
    if (!originals.current.has(key)) originals.current.set(key, value);
  };

  // Start loading the local model while the visitor reads the page instead of
  // waiting until they press the language switch.
  useEffect(() => {
    api.post('/translation/warm').catch(() => {});
  }, []);

  const restoreEnglish = () => {
    requestId.current += 1;
    observer.current?.disconnect();
    clearTimeout(timer.current);
    originals.current.forEach((value, key) => {
      if (key.kind === 'text' && key.node.isConnected) key.node.nodeValue = value;
      if (key.kind === 'attribute' && key.element.isConnected) key.element.setAttribute(key.name, value);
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
    let translating = false;

    const collect = () => {
      const entries = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (isExcluded(node.parentElement) || !hasMeaningfulText(node.nodeValue)) continue;
        if (textKeys.current.has(node)) continue;
        const key = { kind: 'text', node };
        textKeys.current.set(node, key);
        remember(key, node.nodeValue);
        entries.push({ key, text: node.nodeValue.trim(), apply: (value) => {
          const original = originals.current.get(key);
          const leading = original.match(/^\s*/)?.[0] || '';
          const trailing = original.match(/\s*$/)?.[0] || '';
          node.nodeValue = `${leading}${value}${trailing}`;
        } });
      }

      document.querySelectorAll('*').forEach((element) => {
        if (isExcluded(element)) return;
        TRANSLATABLE_ATTRIBUTES.forEach((name) => {
          const value = element.getAttribute(name);
          if (!hasMeaningfulText(value)) return;
          let savedAttributes = attributeKeys.current.get(element);
          if (savedAttributes?.has(name)) return;
          const key = { kind: 'attribute', element, name };
          if (!savedAttributes) {
            savedAttributes = new Map();
            attributeKeys.current.set(element, savedAttributes);
          }
          savedAttributes.set(name, key);
          remember(key, value);
          entries.push({ key, text: value, apply: (translated) => element.setAttribute(name, translated) });
        });
      });
      return entries;
    };

    const translatePending = async () => {
      if (translating || id !== requestId.current) return;
      const entries = collect();
      if (!entries.length) return;
      const pendingEntries = [];
      entries.forEach((entry) => {
        const cached = translationCache.current[entry.text];
        if (cached) entry.apply(cached);
        else pendingEntries.push(entry);
      });
      if (!pendingEntries.length) return;
      translating = true;
      try {
        for (let offset = 0; offset < pendingEntries.length; offset += BATCH_SIZE) {
          const batch = pendingEntries.slice(offset, offset + BATCH_SIZE);
          const response = await api.post('/translation/translate', {
            contents: batch.map((entry) => entry.text),
            target: 'bn',
            source: 'en',
          });
          if (id !== requestId.current) return;
          response.data.translations.forEach((value, index) => {
            translationCache.current[batch[index].text] = value;
            batch[index].apply(value);
          });
          writeCache(translationCache.current);
        }
        setNotice('');
      } catch (error) {
        // Keep English visible when translation is temporarily unavailable.
        if (id === requestId.current) {
          setNotice(error.response?.data?.message || 'Translation is unavailable. Please try again.');
        }
      } finally {
        translating = false;
      }
    };

    const schedule = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(translatePending, 80);
    };
    observer.current = new MutationObserver(schedule);
    observer.current.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TRANSLATABLE_ATTRIBUTES });
    schedule();
    return () => {
      observer.current?.disconnect();
      clearTimeout(timer.current);
    };
  }, [language]);

  return notice ? <div className="translation-notice" role="status">{notice}</div> : null;
}
