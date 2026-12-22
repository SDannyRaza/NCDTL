import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

const katexCache = new Map();
const MAX_CACHE = 256;

/**
 * Render LaTeX with KaTeX using a bounded module-level cache so repeated
 * renders across tabs and cursor scrubs do not re-parse static expressions.
 */
export function renderCachedKatex(tex, { displayMode = true, throwOnError = false, output = 'htmlAndMathml' } = {}) {
  const key = `${displayMode ? 'D' : 'I'}:${output}:${tex}`;
  let html = katexCache.get(key);
  if (html === undefined) {
    html = katex.renderToString(tex, { displayMode, throwOnError, output });
    if (katexCache.size >= MAX_CACHE) {
      const oldest = katexCache.keys().next().value;
      katexCache.delete(oldest);
    }
    katexCache.set(key, html);
  }
  return html;
}

export default function MathFormula({
  tex,
  className = '',
  displayMode = true,
  throwOnError = false,
  output = 'htmlAndMathml',
}) {
  const html = useMemo(
    () => renderCachedKatex(tex, { displayMode, throwOnError, output }),
    [tex, displayMode, throwOnError, output],
  );
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
