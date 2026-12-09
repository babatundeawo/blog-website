import { renderMarkdown } from './markdown.js';

const $ = (id) => document.getElementById(id);
const STRIP = /^(#{1,3} |> |[-*] |\d+[.)] )/;

function insert(ta, text, s, e) {
  ta.focus();
  ta.setSelectionRange(s, e);
  if (!document.execCommand('insertText', false, text)) ta.setRangeText(text, s, e, 'end');
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

function wrap(ta, before, after, placeholder) {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  const sel = v.slice(s, e);
  const bl = before.length; const al = after.length;
  const around = v.slice(s - bl, s) === before && v.slice(e, e + al) === after && !(before === '*' && v[s - 2] === '*');
  if (around) { insert(ta, sel, s - bl, e + al); ta.setSelectionRange(s - bl, s - bl + sel.length); return; }
  const text = sel || placeholder;
  insert(ta, before + text + after, s, e);
  ta.setSelectionRange(s + bl, s + bl + text.length);
}

function prefix(ta, rx, make) {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  const start = v.lastIndexOf('\n', s - 1) + 1;
  let end = v.indexOf('\n', e);
  if (end === -1) end = v.length;
  const lines = v.slice(start, end).split('\n');
  const all = lines.every((l) => rx.test(l));
  const next = lines.map((l, i) => (all ? l.replace(rx, '') : make(i) + l.replace(STRIP, ''))).join('\n');
  insert(ta, next, start, end);
  ta.setSelectionRange(start, start + next.length);
}

function ask(label) {
  const d = $('pdlg'); const i = $('pdlgInput');
  $('pdlgLabel').textContent = label;
  i.value = 'https://';
  return new Promise((resolve) => {
    d.addEventListener('close', () => resolve(d.returnValue === 'yes' && i.value.trim() ? i.value.trim() : null), { once: true });
    d.returnValue = 'no';
    d.showModal();
    i.focus(); i.select();
  });
}

export function mountEditor({ bar, ta, preview, notify }) {
  const run = async (fn) => { const s = ta.selectionStart; const e = ta.selectionEnd; await fn(s, e); };
  const tools = [
    { label: 'Bold (Ctrl+B)', html: '<b>B</b>', key: 'b', go: () => wrap(ta, '**', '**', 'bold text') },
    { label: 'Italic (Ctrl+I)', html: '<i>I</i>', key: 'i', go: () => wrap(ta, '*', '*', 'italic text') },
    { label: 'Strikethrough', html: '<s>S</s>', go: () => wrap(ta, '~~', '~~', 'text') },
    null,
    { label: 'Heading', html: 'H1', go: () => prefix(ta, /^# /, () => '# ') },
    { label: 'Subheading', html: 'H2', go: () => prefix(ta, /^## /, () => '## ') },
    { label: 'Quote', html: '❝', go: () => prefix(ta, /^> /, () => '> ') },
    null,
    { label: 'Bulleted list', html: '• List', go: () => prefix(ta, /^[-*] /, () => '- ') },
    { label: 'Numbered list', html: '1. List', go: () => prefix(ta, /^\d+[.)] /, (i) => `${i + 1}. `) },
    { label: 'Code', html: '&lt;/&gt;', go: () => wrap(ta, '`', '`', 'code') },
    null,
    {
      label: 'Link (Ctrl+K)', html: 'Link', key: 'k',
      go: async () => {
        const s = ta.selectionStart; const e = ta.selectionEnd; const sel = ta.value.slice(s, e) || 'link text';
        const url = await ask('Link address (https://…)');
        if (!url) return ta.focus();
        if (!/^https?:\/\//i.test(url)) { notify('Links must start with http:// or https://'); return ta.focus(); }
        insert(ta, `[${sel}](${url})`, s, e);
      }
    },
    {
      label: 'Image', html: 'Image',
      go: async () => {
        const s = ta.selectionStart; const e = ta.selectionEnd; const sel = ta.value.slice(s, e) || 'image description';
        const url = await ask('Image address (must start with https://)');
        if (!url) return ta.focus();
        if (!/^https:\/\//i.test(url)) { notify('Image links must start with https://'); return ta.focus(); }
        insert(ta, `\n\n![${sel}](${url})\n\n`, s, e);
      }
    },
    { label: 'Divider', html: '—', go: () => insert(ta, '\n\n---\n\n', ta.selectionStart, ta.selectionEnd) }
  ];

  bar.replaceChildren();
  tools.forEach((t) => {
    if (!t) { const sep = document.createElement('span'); sep.className = 'sep'; sep.setAttribute('aria-hidden', 'true'); bar.append(sep); return; }
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tb'; b.title = t.label; b.setAttribute('aria-label', t.label.replace(/ \(.*\)/, ''));
    b.innerHTML = t.html;
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => run(t.go));
    bar.append(b);
  });

  ta.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      const t = tools.find((x) => x && x.key === e.key.toLowerCase());
      if (t) { e.preventDefault(); run(t.go); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.isComposing) {
      const s = ta.selectionStart; if (s !== ta.selectionEnd) return;
      const v = ta.value; const ls = v.lastIndexOf('\n', s - 1) + 1;
      const m = v.slice(ls, s).match(/^([-*]|(\d+)[.)])\s(.*)$/);
      if (!m) return;
      e.preventDefault();
      if (!m[3]) { insert(ta, '', ls, s); return; }
      insert(ta, `\n${m[2] ? `${+m[2] + 1}. ` : `${m[1]} `}`, s, s);
    }
  });

  let timer;
  const draw = () => { preview.innerHTML = renderMarkdown(ta.value) || '<p class="muted">Nothing to preview yet.</p>'; };
  ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 120); });
  draw();
  return { draw };
}
