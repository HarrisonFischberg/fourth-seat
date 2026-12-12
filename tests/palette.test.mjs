import test from 'node:test';
import assert from 'node:assert/strict';
import { c } from '../src/ui/palette.ts';

function luminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((pair) => {
      const channel = parseInt(pair, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('Lantern Atlas text contrast on solid surfaces stays at least 4.5 to 1', (t) => {
  const pairs = [
    ['ink', 'mint'],
    ['mint', 'selected'],
  ];
  for (const bg of ['bg', 'sheet', 'raised']) {
    for (const fg of ['text', 'sub', 'mint', 'gold', 'iris', 'danger']) pairs.push([fg, bg]);
  }
  let minimum = Infinity;
  for (const [fg, bg] of pairs) {
    const [dark, light] = [luminance(c[fg]), luminance(c[bg])].sort((a, b) => a - b);
    const ratio = (light + 0.05) / (dark + 0.05);
    assert.ok(ratio >= 4.5, fg + ' on ' + bg + ' scored ' + ratio);
    minimum = Math.min(minimum, ratio);
  }
  t.diagnostic(pairs.length + ' pairs, minimum ' + minimum.toFixed(2));
});
