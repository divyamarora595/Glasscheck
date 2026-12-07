import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { ratio, over, required, worstOver, hex } from '../src/contrast.js';
import { decodePng } from '../src/png.js';

test('black on white is 21 to 1', () => {
  assert.equal(ratio([0, 0, 0], [255, 255, 255]).toFixed(2), '21.00');
});

test('ratio does not depend on argument order', () => {
  assert.equal(ratio([20, 40, 90], [240, 230, 10]), ratio([240, 230, 10], [20, 40, 90]));
});

test('known WCAG pair #767676 on white is 4.54', () => {
  assert.equal(ratio([0x76, 0x76, 0x76], [255, 255, 255]).toFixed(2), '4.54');
});

test('half transparent white over black is mid grey', () => {
  assert.deepEqual(over([255, 255, 255], 0.5, [0, 0, 0]), [127.5, 127.5, 127.5]);
});

test('required ratio follows text size, weight and level', () => {
  assert.equal(required({ px: 16, weight: 400 }), 4.5);
  assert.equal(required({ px: 24, weight: 400 }), 3);
  assert.equal(required({ px: 19, weight: 700 }), 3);
  assert.equal(required({ px: 19, weight: 400 }), 4.5);
  assert.equal(required({ px: 16, weight: 400 }, 'AAA'), 7);
  assert.equal(required({ px: 24, weight: 400 }, 'AAA'), 4.5);
});

test('worstOver picks the hardest pixel and ignores pixels outside the rectangle', () => {
  // 2x1 image, left pixel black, right pixel white. White text fails on the right one only.
  const img = { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]) };
  const both = worstOver(img, { x: 0, y: 0, w: 2, h: 1 }, [255, 255, 255], 1);
  assert.equal(both.ratio, 1);
  assert.equal(hex(both.bg), '#ffffff');
  const left = worstOver(img, { x: 0, y: 0, w: 1, h: 1 }, [255, 255, 255], 1);
  assert.equal(left.ratio.toFixed(0), '21');
  assert.equal(worstOver(img, { x: 5, y: 5, w: 1, h: 1 }, [0, 0, 0], 1), null);
});

// Build a real PNG in the test, using every filter type, so the decoder is checked without Chrome.
function makePng(width, height, channels, pixel) {
  const stride = width * channels, rows = [];
  for (let y = 0; y < height; y++) {
    const filter = y % 5, line = Buffer.alloc(stride), cur = [];
    for (let x = 0; x < width; x++) for (let c = 0; c < channels; c++) cur.push(pixel(x, y, c));
    const prevRow = y ? rows[y - 1].plain : new Array(stride).fill(0);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0, b = prevRow[i], c = i >= channels ? prevRow[i - channels] : 0;
      let sub = 0;
      if (filter === 1) sub = a; else if (filter === 2) sub = b; else if (filter === 3) sub = (a + b) >> 1;
      else if (filter === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); sub = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = (cur[i] - sub) & 255;
    }
    rows.push({ plain: cur, out: Buffer.concat([Buffer.from([filter]), line]) });
  }
  const chunk = (type, body) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(body.length, 0); head.write(type, 4, 'latin1');
    return Buffer.concat([head, body, Buffer.alloc(4)]); // CRC is not read by the decoder
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = channels === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows.map((r) => r.out)))), chunk('IEND', Buffer.alloc(0))]);
}

for (const channels of [3, 4]) {
  test(`decodePng reads ${channels} channel PNG with all five filters`, () => {
    const px = (x, y, c) => (x * 37 + y * 53 + c * 11) % 256;
    const img = decodePng(makePng(7, 10, channels, px));
    assert.equal(img.width, 7);
    assert.equal(img.height, 10);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 7; x++) {
      const o = (y * 7 + x) * 4;
      assert.deepEqual([...img.data.subarray(o, o + 3)], [px(x, y, 0), px(x, y, 1), px(x, y, 2)]);
      if (channels === 3) assert.equal(img.data[o + 3], 255);
    }
  });
}

test('decodePng rejects data that is not a PNG', () => {
  assert.throws(() => decodePng(Buffer.from('not a png at all')), /Not a PNG/);
});
