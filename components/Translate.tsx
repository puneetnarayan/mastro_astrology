'use client';
import { useEffect } from 'react';
import type { Lang } from '@/lib/interpret/corpus';
import { toFrench } from '@/lib/french';

const ATTRS = ['title', 'aria-label', 'placeholder'];
/** Shows the interface in French by replacing known English texts on the page. Anything inside [data-raw], such as names and own texts, is left alone. */
export function Translate({ lang }: { lang: Lang }) {
  useEffect(() => {
    document.documentElement.lang = lang;
    if (lang !== 'fr') return;
    const texts = new Map<Text, [string, string]>(), attrs = new Map<Element, Map<string, [string, string]>>();
    const text = (n: Text) => { const v = n.data; if (texts.get(n)?.[1] === v || !v.trim() || n.parentElement?.closest('[data-raw],script,style,textarea')) return; const f = toFrench(v); if (f !== null && f !== v) { texts.set(n, [v, f]); n.data = f; } };
    const attr = (e: Element) => { for (const a of ATTRS) { const v = e.getAttribute(a); if (!v || attrs.get(e)?.get(a)?.[1] === v || e.closest('[data-raw]')) continue; const f = toFrench(v); if (f !== null && f !== v) { let m = attrs.get(e); if (!m) attrs.set(e, (m = new Map())); m.set(a, [v, f]); e.setAttribute(a, f); } } };
    const walk = (n: Node) => { if (n instanceof Text) return text(n); if (!(n instanceof Element)) return; attr(n); n.childNodes.forEach(walk); };
    walk(document.body);
    const o = new MutationObserver((l) => {
      for (const m of l) { if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target as Text); else attr(m.target as Element); }
      if (texts.size > 20000) for (const n of texts.keys()) if (!n.isConnected) texts.delete(n);
    });
    o.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    return () => { o.disconnect(); texts.forEach(([en, fr], n) => { if (n.data === fr) n.data = en; }); attrs.forEach((m, e) => m.forEach(([en, fr], a) => { if (e.getAttribute(a) === fr) e.setAttribute(a, en); })); };
  }, [lang]);
  return null;
}
