type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown>;

/** Minimaler DOM-Helfer */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = String(v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'dataset' && typeof v === 'object') Object.assign(el.dataset, v);
      else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function icon(svg: string, cls = 'ic') {
  const span = document.createElement('span');
  span.className = cls;
  span.innerHTML = svg;
  return span;
}

export function clear(el: Element) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export const fmt = {
  cm: (m: number, digits = 1) => `${(m * 100).toFixed(digits).replace('.', ',')}`,
  num: (v: number, digits = 1) => v.toFixed(digits).replace('.', ','),
};

export function parseNum(s: string): number {
  return parseFloat(s.replace(',', '.').trim());
}
