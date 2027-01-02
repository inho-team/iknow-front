import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync('packages/ui/styles.css', 'utf8');
const palettes = [...css.matchAll(/color-scheme: (light|dark);([^}]+)/g)].map(([, , block]) =>
  Object.fromEntries([...block.matchAll(/--iknow-([\w-]+): #([a-f0-9]+);/g)].map(([, name, hex]) => [name, hex]))
);

function luminance(hex) {
  const [r, g, b] = (hex.length === 3 ? [...hex].map((c) => c + c) : hex.match(/../g)).map((value) => {
    const v = parseInt(value, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

test('theme parity, WCAG contrast and spacing grid', () => {
  assert.equal(palettes.length, 3);
  assert.deepEqual(palettes[1], palettes[2]);
  for (const palette of palettes) {
    assert.deepEqual(Object.keys(palette).sort(), Object.keys(palettes[0]).sort());
    function check(a, b, target = 4.5) {
      const x = luminance(palette[a]),
        y = luminance(palette[b]);
      const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      assert.ok(ratio >= target, a + '/' + b + ' contrast ' + ratio);
    }
    for (const bg of ['surface', 'bg']) {
      for (const fg of ['ink', 'muted', 'action', 'critical', 'warning']) check(fg, bg);
      for (const fg of ['control-border', 'focus']) check(fg, bg, 3);
    }
    for (const tone of ['neutral', 'critical', 'positive', 'warning', 'action']) check(tone, tone + '-bg');
    for (const bg of ['action-bg', 'neutral-bg', 'surface']) check('ink', bg);
    check('action-ink', 'critical');
    for (const button of ['action', 'action-hover', 'action-pressed']) check('action-ink', button);
  }
  for (const [, name, size] of css.matchAll(/--iknow-space-(\d+): ([\d.]+)rem/g)) {
    assert.equal(Number(size) * 16, Number(name));
    assert.equal(Number(name) % 4, 0);
  }
});

function multiply(matrix, v) {
  return matrix.map((row) => row.reduce((sum, c, i) => sum + c * v[i], 0));
}
function lab(hex, simulation) {
  const input = hex
    .match(/../g)
    .map((s) => parseInt(s, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const rgb = simulation ? multiply(simulation, input).map((v) => Math.min(1, Math.max(0, v))) : input;
  const [x, y, z] = multiply(
    [
      [0.4124564, 0.3575761, 0.1804375],
      [0.2126729, 0.7151522, 0.072175],
      [0.0193339, 0.119192, 0.9503041]
    ],
    rgb
  )
    .map((n, i) => n / [0.95047, 1, 1.08883][i])
    .map((t) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 841) / 108 + 4 / 29));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
test('chart palette separation under Machado full severity simulations and layout tokens', () => {
  for (const name of ['content-wide', 'sidebar-width', 'chart-height-md'])
    assert.ok(css.includes('--iknow-' + name + ':'));
  for (const name of ['sr-only', 'skip-link']) assert.ok(css.includes('.iknow-' + name));
  const matrices = [
    null,
    [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998]
    ],
    [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881]
    ],
    [
      [1.255528, -0.076749, -0.178779],
      [-0.078411, 0.930809, 0.147602],
      [0.004733, 0.691367, 0.3039]
    ]
  ];
  for (const palette of palettes) {
    const colors = [1, 2, 3, 4, 5, 6].map((n) => palette['chart-' + n]);
    for (const c of [...colors, palette['chart-other']])
      for (const bg of ['bg', 'surface']) {
        const a = luminance(c),
          b = luminance(palette[bg]);
        assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3, c + ' vs ' + bg);
      }
    for (const matrix of matrices) {
      const points = colors.map((c) => lab(c, matrix));
      for (const [i, p] of points.entries())
        for (const q of points.slice(i + 1)) {
          const delta = Math.hypot(...p.map((v, j) => v - q[j]));
          assert.ok(delta >= (matrix ? 8 : 20), 'Delta E ' + delta);
        }
    }
  }
});
