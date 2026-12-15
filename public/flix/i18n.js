import {LANGUAGE_KEY, resolveLanguage, translateText, validLanguage} from './i18n-core.js';

let saved;
try { saved = localStorage.getItem(LANGUAGE_KEY); } catch {}
let language = resolveLanguage(new URL(location.href).searchParams.get('lang'), saved);
export const getLanguage = () => language;
export const t = text => translateText(text, language);
export const confirmLocalized = message => window.confirm(t(message));
export {original} from './i18n-core.js';

// This adapter localizes the existing DOM without recreating controls, reloading
// the catalog, or touching playback and form state. Original text belongs to its
// node, so switching back is lossless and removed cards can be garbage-collected.
const sources = new WeakMap();
const attributes = ['aria-label', 'aria-roledescription', 'title', 'placeholder', 'alt'];
const excluded = 'script,style,textarea,code,pre,[data-i18n-ignore],[translate="no"],#quickEditor';
const options = {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:[...attributes,'data-i18n-ignore']};
let observer;

function localized(node, key, current) {
  let records = sources.get(node);
  if (!records) { records = new Map(); sources.set(node, records); }
  let record = records.get(key);
  if (!record || current !== record.output) record = {source:current};
  record.output = t(record.source);
  records.set(key, record);
  return record.output;
}

function visit(node) {
  const element = node.nodeType === 1 ? node : node.parentElement;
  if (!element || element.closest(excluded)) return;
  if (node.nodeType === 3) {
    const next = localized(node, 'text', node.data);
    if (next !== node.data) node.data = next;
    return;
  }
  if (node.nodeType !== 1) return;
  // A label-only <option> uses its text as its submitted value. Freeze the
  // original value before translation, including for dynamically added options.
  if (node.tagName === 'OPTION' && !node.hasAttribute('value')) node.setAttribute('value', node.value);
  for (const attr of attributes) if (node.hasAttribute(attr)) {
    const value = node.getAttribute(attr), next = localized(node, attr, value);
    if (next !== value) node.setAttribute(attr, next);
  }
  for (const child of node.childNodes) visit(child);
}

function observe() {
  observer.observe(document.body, options);
  const title = document.querySelector('title');
  if (title) observer.observe(title, {childList:true, characterData:true, subtree:true});
}
function paint(roots = [document.body, document.querySelector('title')]) {
  observer?.disconnect();
  for (const root of roots) if (root?.isConnected) visit(root);
  if (observer) observe();
}

function picker() {
  const label = document.createElement('label');
  label.className = 'language-picker';
  label.setAttribute('data-i18n-ignore', '');
  const icon = document.createElement('span');
  icon.className = 'language-icon';
  icon.textContent = '◎';
  icon.setAttribute('aria-hidden', 'true');
  const select = document.createElement('select');
  select.className = 'language-select';
  select.append(new Option('한국어', 'ko'), new Option('English', 'en'));
  select.addEventListener('change', () => setLanguage(select.value));
  label.append(icon, select);
  return label;
}

function syncPickers() {
  document.documentElement.lang = language;
  for (const select of document.querySelectorAll('.language-select')) {
    select.value = language;
    select.setAttribute('aria-label', language === 'en' ? 'Language' : '언어 선택');
  }
}

export function setLanguage(value) {
  if (!validLanguage(value)) return;
  language = value;
  try { localStorage.setItem(LANGUAGE_KEY, value); } catch {}
  // Keep the current route, work, episode, hash and history state. This also
  // preserves the selection on reload when browser storage is unavailable.
  const url = new URL(location.href);
  url.searchParams.set('lang', value);
  window.history.replaceState(window.history.state, '', url);
  syncPickers();
  paint();
  window.dispatchEvent(new CustomEvent('sosoking:languagechange', {detail:{language}}));
}

function start() {
  const header = document.querySelector('.topbar, .public-header-inner, body > header');
  if (header) header.append(picker());
  // The initial consent dialog makes the header inert. Give it its own control
  // so English is available before consent, without changing consent itself.
  document.getElementById('viewerConsent')?.prepend(picker());
  syncPickers();
  try { localStorage.setItem(LANGUAGE_KEY, language); } catch {}
  paint();
  observer = new MutationObserver(records => {
    const roots = new Set();
    for (const record of records) {
      if (record.type === 'childList') for (const node of record.addedNodes) roots.add(node);
      else roots.add(record.target);
    }
    // Do not repeatedly walk an entire card for each of its child mutations.
    paint([...roots].filter(node => ![...roots].some(other => other !== node && other.contains?.(node))));
  });
  observe();
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download')) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !['http:','https:'].includes(url.protocol) || /^\/(admin|creator-studio\/approval)(\/|$)/.test(url.pathname) || link.getAttribute('href').startsWith('#')) return;
    url.searchParams.set('lang', language);
    link.href = url.href;
  }, true);
  window.addEventListener('storage', event => {
    if (event.key === LANGUAGE_KEY && validLanguage(event.newValue)) setLanguage(event.newValue);
  });
}

// Importing this module for native confirmation messages also initializes the
// same singleton; admin pages do not import it.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
else start();
