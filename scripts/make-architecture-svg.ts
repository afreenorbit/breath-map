/** Writes docs/architecture.svg from the same Pipeline component the How it works page uses.  npx tsx --tsconfig web/tsconfig.json scripts/make-architecture-svg.ts */
import { writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const p = '../web/src/components/Pipeline.js';
const { Pipeline } = await import(p);
const colors: Record<string, string> = { '--paper': '#fbf5e9', '--chest': '#ff7a59', '--belly': '#3ddbb4', '--gold': '#f5c26b', '--lilac': '#a98bff', '--text': '#f6f1ff', '--muted': '#b7aacd' };
let svg = renderToStaticMarkup(createElement(Pipeline));
svg = svg.replace(/var\((--[a-z]+)\)/g, (_, v: string) => colors[v] ?? '#fff');
svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/class="pipeline"/, '');
svg = svg.replace(/(<svg[^>]*>)/, `$1<style>.pt{fill:#f6f1ff;font:600 14px Inter,Helvetica,Arial,sans-serif}.ps{fill:#b7aacd;font:12px Inter,Helvetica,Arial,sans-serif}</style><rect width="1080" height="250" rx="20" fill="#140f1f"/>`);
writeFileSync(new URL('../docs/architecture.svg', import.meta.url), svg);
console.log('wrote docs/architecture.svg');
