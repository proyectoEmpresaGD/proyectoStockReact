import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../../src/styles/phase4-design.css',import.meta.url),'utf8');
const blocks=[css.match(/\.cjm-design-2026\s*\{([^}]+)\}/)[1],css.match(/:root\[data-theme='dark'\] \.cjm-design-2026\s*\{([^}]+)\}/)[1]];
const tokens=blocks.map(b=>Object.fromEntries([...b.matchAll(/(--cjm-[\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()])));
const lum=hex=>{const rgb=hex.match(/[\da-f]{2}/gi).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
for(const [i,t] of tokens.entries()){
 for(const [a,b,min] of [['text','surface',4.5],['muted','surface',4.5],['muted','surface-muted',4.5],['on-action','action',4.5],['on-action','action-hover',4.5],['focus','surface',3],['focus','bg',3],['control-border','surface',3],['success-text','success-bg',4.5],['warning-text','warning-bg',4.5],['danger-text','danger-bg',4.5]]){
 test(`${i?'oscuro':'claro'}: ${a}/${b} >= ${min}`,()=>{const ratio=contrast(t['--cjm-'+a],t['--cjm-'+b]); assert.ok(ratio>=min,`${ratio.toFixed(2)} < ${min}`);});
 }
}
test('los controles comunes consumen los tokens de acción y foco',()=>{assert.match(css,/\.cjm-design-2026 \.cjm-primary-button \{\s*background: var\(--cjm-action\);\s*color: var\(--cjm-on-action\)/);assert.match(css,/focus-visible \{\s*outline: 2px solid var\(--cjm-focus\)/);});
