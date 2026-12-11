// Small DOM helpers shared by every screen.
import { niceDay } from '../rules/dates.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const memSS = {};
export const sget = k => { try { return sessionStorage.getItem(k); } catch { return memSS[k] ?? null; } };
export const sset = (k, v) => { try { sessionStorage.setItem(k, v); } catch { memSS[k] = String(v); } };
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const nl2br = s => esc(s).replace(/\n/g, '<br>');
export const day = d => (d ? esc(niceDay(String(d).slice(0, 10))) : '—');
export const money = n => '£' + (Number(n) || 0).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const hours = h => (Number(h) || 0).toFixed(1) + ' h';

export function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3200);
}

/** Form values as an object. Checkboxes become booleans; data-num inputs become numbers. */
export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.multi !== undefined) { (out[el.name] ||= []); if (el.checked) out[el.name].push(el.value); }
      else out[el.name] = el.checked;
    } else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else if (el.type === 'file') continue;
    else out[el.name] = el.dataset.num !== undefined && el.value !== '' ? Number(el.value) : el.value;
  }
  return out;
}

/** Field markup. */
export function field(label, name, value = '', { type = 'text', options, rows, required, hint, num, full, step, placeholder } = {}) {
  const id = 'f_' + name + '_' + Math.random().toString(36).slice(2, 7);
  let input;
  if (type === 'select') {
    const opts = Array.isArray(options) ? options.map(o => [o, o]) : Object.entries(options);
    input = `<select id="${id}" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  } else if (type === 'textarea') {
    input = `<textarea id="${id}" name="${name}" rows="${rows || 4}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}>${esc(value)}</textarea>`;
  } else if (type === 'checkbox') {
    return `<label class="check${full ? ' full' : ''}"><input type="checkbox" name="${name}"${value ? ' checked' : ''}> <span>${esc(label)}</span></label>`;
  } else {
    input = `<input id="${id}" name="${name}" type="${type}" value="${esc(value)}"${required ? ' required' : ''}${num ? ' data-num' : ''}${step ? ` step="${step}"` : ''}${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}>`;
  }
  return `<div class="field${full ? ' full' : ''}"><label for="${id}">${esc(label)}</label>${input}${hint ? `<small>${esc(hint)}</small>` : ''}</div>`;
}

/** Modal dialog. Returns the form values, or null if cancelled. */
export function modal(title, bodyHtml, { submit = 'Save', wide = false, onOpen } = {}) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<form class="modal${wide ? ' wide' : ''}" novalidate>
      <header><h2>${esc(title)}</h2><button type="button" class="icon" data-x aria-label="Close">✕</button></header>
      <div class="modal-body">${bodyHtml}</div>
      <footer>${submit ? `<button type="button" class="ghost" data-x>Cancel</button><button class="primary" type="submit">${esc(submit)}</button>` : '<button type="button" class="primary" data-x>Close</button>'}</footer>
    </form>`;
    document.body.appendChild(wrap);
    const form = wrap.querySelector('form');
    const close = v => { wrap.remove(); resolve(v); };
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-x]')) close(null); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const bad = [...form.querySelectorAll('[required]')].find(x => !x.value.trim());
      if (bad) { bad.focus(); bad.classList.add('invalid'); return; }
      close({ ...formData(form), _form: form });
    });
    if (onOpen) onOpen(form);
    const first = form.querySelector('input:not([type=checkbox]),textarea,select');
    if (first) setTimeout(() => first.focus(), 30);
  });
}

export async function confirmBox(text, ok = 'Yes') {
  const r = await modal('Please confirm', `<p>${esc(text)}</p>`, { submit: ok });
  return !!r;
}

/** Save a file: native share sheet in the Android app, a normal download in a browser. */
export async function saveFile(name, blob) {
  const cap = globalThis.Capacitor;
  if (cap?.isNativePlatform?.()) {
    try {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
      const res = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
      await Share.share({ title: name, url: res.uri });
      return;
    } catch (e) { console.warn(e); }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const BASE_DOC_CSS = `body{font:10.5pt/1.42 Georgia,serif;margin:0;color:#111}h1{font-size:18pt;margin:0 0 4pt}h2{font-size:13pt;margin:14pt 0 6pt}
.box{border:1px solid #444;padding:8pt;min-height:40pt}.pagebreak{page-break-after:always;height:0}table{border-collapse:collapse;width:100%}
td,th{border:1px solid #999;padding:4pt 6pt;text-align:left;font-size:10pt}.pass{color:#166534}.fail{color:#9f1239}
tr,.sign,.box{page-break-inside:avoid;break-inside:avoid}h1,h2,h3{page-break-after:avoid;break-after:avoid}`;
const PRINT_CSS = `@page{size:A4 portrait;margin:18mm 18mm 20mm}html{background:#fff}${BASE_DOC_CSS}
@media screen{body{width:210mm;min-height:297mm;margin:10mm auto;padding:18mm;box-sizing:border-box;box-shadow:0 2px 12px #0003}}`;

/** Prefix every selector in a plain stylesheet (no @-rules) with a scope; "body" becomes the scope itself. */
export function scopeCss(css, scope) {
  return css.replace(/(^|})\s*([^{}]+)\{/g, (m, a, sel) => `${a} ${sel.split(',').map(x => x.trim() === 'body' ? scope : `${scope} ${x.trim()}`).join(',')}{`);
}

export function printableDoc(title, bodyHtml, extraCss = '') {
  return `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}${extraCss}</style></head><body>${bodyHtml}</body></html>`;
}

/** Print in the browser; in the app, share the document as an HTML file instead. */
export async function printOrSave(title, bodyHtml, extraCss = '') {
  const html = printableDoc(title, bodyHtml, extraCss);
  if (globalThis.Capacitor?.isNativePlatform?.()) return saveFile(title.replace(/[^\w\- ]+/g, '') + '.html', new Blob([html], { type: 'text/html' }));
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { saveFile(title + '.html', new Blob([html], { type: 'text/html' })); } setTimeout(() => f.remove(), 2000); }, 250);
}

/** Signature pad inside a modal. */
export function signaturePad(canvas) {
  const ctx = canvas.getContext('2d');
  const ratio = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 400, hgt = canvas.clientHeight || 140;
  canvas.width = w * ratio; canvas.height = hgt * ratio; ctx.scale(ratio, ratio);
  ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.strokeStyle = '#111';
  let drawing = false, used = false;
  const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => { drawing = true; used = true; canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); });
  canvas.addEventListener('pointermove', e => { if (drawing) { ctx.lineTo(...pos(e)); ctx.stroke(); } });
  canvas.addEventListener('pointerup', () => { drawing = false; });
  return { clear() { ctx.clearRect(0, 0, w, hgt); used = false; }, data: () => (used ? canvas.toDataURL('image/png') : '') };
}
