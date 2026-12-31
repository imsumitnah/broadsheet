// Rich paste: formatting, tables, LaTeX equations, images and Mermaid diagrams.
const Rich = (() => {
  const clean = (h) => DOMPurify.sanitize(h, {
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style', 'id', 'color', 'bgcolor', 'contenteditable']
  });
  const box = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d; };
  const mathTag = (tex, block) => {
    const s = document.createElement('span');
    s.className = 'math';
    s.dataset.tex = tex.trim();
    if (block) s.dataset.block = '1';
    return s;
  };
  const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?![\s\d])([^$\n]*?[^$\s\\])\$/g;
  const mathHTML = (md) => md.split(/(```[\s\S]*?```|`[^`\n]*`)/).map((part, i) =>
    i % 2 ? part : part.replace(MATH, (m, a, b, c, d) => mathTag(a || b || c || d, a || b).outerHTML)).join('');

  function draw(root) {
    root.querySelectorAll('.math').forEach((s) => {
      s.contentEditable = 'false';
      try { katex.render(s.dataset.tex, s, { output: 'mathml', displayMode: !!s.dataset.block, throwOnError: false }); }
      catch { s.textContent = s.dataset.tex; }
    });
  }
  async function diagrams(root) {
    if (!window.mermaid) return;
    const nodes = [];
    root.querySelectorAll('pre').forEach((pre) => {
      const text = pre.textContent.trim();
      if (!/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|mindmap|timeline)\b/.test(text)) return;
      const d = document.createElement('div');
      d.className = 'diagram';
      d.textContent = text;
      pre.replaceWith(d);
      nodes.push(d);
    });
    if (!nodes.length) return;
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
    try { await mermaid.run({ nodes }); } catch {}
  }
  function fromHTML(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('.katex-display, .katex, mjx-container').forEach((n) => {
      if (!doc.body.contains(n)) return;
      const tex = n.querySelector('annotation[encoding="application/x-tex"]');
      if (tex) n.replaceWith(mathTag(tex.textContent, n.matches('.katex-display, [display="true"]')));
    });
    doc.querySelectorAll('pre').forEach((pre) => {
      const code = pre.querySelector('code');
      if (code) pre.replaceChildren(code);
    });
    const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walk.nextNode()) texts.push(walk.currentNode);
    texts.forEach((t) => {
      MATH.lastIndex = 0;
      if (t.parentElement.closest('pre, code') || !MATH.test(t.data)) return;
      const esc = t.data.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      t.replaceWith(...box(mathHTML(esc)).childNodes);
    });
    return doc.body.innerHTML;
  }
  function shrink(file, done) {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 800 / img.width);
      const c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      done(c.toDataURL('image/jpeg', 0.8));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  }
  function editor(html, onChange) {
    const ed = box(clean(html));
    ed.className = 'text editor';
    ed.contentEditable = 'true';
    ed.setAttribute('role', 'textbox');
    ed.setAttribute('aria-label', 'Article');
    draw(ed);
    const insert = (h) => { ed.focus(); document.execCommand('insertHTML', false, h); onChange(); };
    ed.addEventListener('input', onChange);
    ed.addEventListener('paste', (e) => {
      e.preventDefault();
      const data = e.clipboardData;
      const rich = data.getData('text/html');
      const plain = data.getData('text/plain');
      const file = [...data.files].find((f) => f.type.startsWith('image/'));
      if (!rich && !plain && file) return shrink(file, (url) => insert('<img alt="Pasted image" src="' + url + '">'));
      const formatted = /<(p|h\d|ul|ol|table|strong|b|em|i|pre|img|svg|math|blockquote)\b|katex/i.test(rich);
      const out = box(clean(formatted ? fromHTML(rich) : marked.parse(mathHTML(plain))));
      draw(out);
      insert(out.innerHTML);
    });
    return ed;
  }
  function value(ed) {
    const copy = ed.cloneNode(true);
    copy.querySelectorAll('.math').forEach((s) => { s.textContent = ''; });
    const html = clean(copy.innerHTML);
    copy.querySelectorAll('.math').forEach((s) => { s.textContent = s.dataset.tex; });
    const hasMedia = copy.querySelector('img, svg, table, .math');
    return { html, body: copy.textContent.trim() || (hasMedia ? 'Illustrated article' : '') };
  }
  function view(a) {
    const d = box(a.html ? clean(a.html) : '');
    d.className = 'text rich';
    if (!a.html) { d.textContent = a.body; d.className = 'text'; }
    draw(d);
    setTimeout(() => diagrams(d));
    return d;
  }
  return { editor, value, view };
})();
