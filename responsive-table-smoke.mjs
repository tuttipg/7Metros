import fs from 'node:fs';
import assert from 'node:assert/strict';

const css = fs.readFileSync(new URL('./v3.css', import.meta.url), 'utf8');

assert.match(css, /\.table-scroll\s*\{[^}]*overflow-x\s*:\s*auto/si, 'table-scroll must allow horizontal scrolling');
assert.match(css, /\.table-scroll\s*\{[^}]*max-width\s*:\s*100%/si, 'table-scroll must stay within its parent width');
assert.match(css, /\.table-scroll\s*\{[^}]*-webkit-overflow-scrolling\s*:\s*touch/si, 'table-scroll must support touch momentum scrolling');
assert.match(css, /\.table-scroll\s*>\s*\.data-table\s*\{[^}]*min-width\s*:\s*720px/si, 'wide tables need a safe minimum width');
assert.match(css, /\.table-scroll\s*>\s*\.data-table\.compact\s*\{[^}]*min-width\s*:\s*560px/si, 'compact tables need a smaller safe minimum width');


const mobileCss = fs.readFileSync(new URL('./features.css', import.meta.url), 'utf8');
assert.match(mobileCss, /Mobile legibility 7Metros[\s\S]*\.competition-select, \.filter-select\s*\{[^}]*min-height:44px;[^}]*font-size:13px/, 'Mobile filters must be readable and touch friendly');
assert.match(mobileCss, /Mobile legibility 7Metros[\s\S]*\.feature-match-team\s*\{[^}]*font-size:12px/, 'Mobile fixtures must not be rendered as 8px text');

console.log('Responsive table contract OK');
