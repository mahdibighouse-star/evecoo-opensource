// Server-side helpers for app/layout.tsx: a pre-paint script and CSS so `?<section>=<variant>` and `?all=<variant>`
// never flash the default variant. Generated from the registry in ./variants.ts. See docs/VARIANTS.md.
import { COMPARE, SECTIONS } from './variants';

const ids = () => Object.fromEntries(Object.entries(SECTIONS).map(([s, d]) => [s, Object.keys(d.variants)]));

/** Sets data-<section>="<variant>" on <html> before first paint. Specific params beat `all`. */
export function variantScript(): string {
  if (!COMPARE) return '';
  return (
    `try{var S=${JSON.stringify(ids())},q=new URLSearchParams(location.search),a=q.get('all'),d=document.documentElement;` +
    `for(var s in S){var v=q.get(s);if(S[s].indexOf(v)<0)v=S[s].indexOf(a)>=0?a:null;if(v)d.setAttribute('data-'+s,v)}` +
    `if(q.get('embed')==='1'){d.setAttribute('data-embed','1');var k=location.hash.slice(1);if(S[k])d.setAttribute('data-embed-only',k)}}catch(e){}`
  );
}

/** Hides every server-rendered (default) slot whose variant differs from the requested one. */
export function variantCss(): string {
  if (!COMPARE) return '';
  const out: string[] = [];
  for (const [s, v] of Object.entries(ids())) for (const id of v) out.push(`html[data-${s}="${id}"] [data-vslot="${s}"]:not([data-v="${id}"]){display:none}`);
  // embed=1 (the /compare/ previews): no chrome, and only the requested section (#<section key>) is rendered visibly.
  out.push('html[data-embed] .announce,html[data-embed] .site-nav,html[data-embed] .cmp,html[data-embed] .site-footer,html[data-embed] .final{display:none!important}');
  out.push('html[data-embed],html[data-embed] body{background:#fff}');
  for (const s of Object.keys(ids())) out.push(`html[data-embed-only="${s}"] [data-vslot]:not([data-vslot="${s}"]){display:none!important}`);
  out.push('html[data-embed-only]:not([data-embed-only="hero"]) .atmo{display:none!important}');
  return out.join('');
}
