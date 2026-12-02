import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, createTAP } from '../docs/tap.mjs';

const bitmap = Uint8Array.from({ length: 6144 }, (_, i) => (i * 37 + 11) & 0xff);
const attrsA = Uint8Array.from({ length: 768 }, (_, i) => i % 128);
const attrsB = Uint8Array.from({ length: 768 }, (_, i) => (i * 3) % 128);

function parseTap(bytes) {
  const blocks = [];
  let at = 0;
  while (at < bytes.length) {
    assert.ok(at + 2 <= bytes.length, 'complete TAP length word');
    const length = bytes[at] | (bytes[at + 1] << 8);
    at += 2;
    assert.ok(length >= 2 && at + length <= bytes.length, 'complete TAP block');
    const body = bytes.slice(at, at + length);
    assert.equal(body.reduce((xor, byte) => xor ^ byte, 0), 0, 'block XOR');
    blocks.push(body);
    at += length;
  }
  assert.equal(at, bytes.length);
  return blocks;
}

function headerName(block) {
  return new TextDecoder().decode(block.slice(2, 12));
}

function headerLength(block) {
  return block[12] | (block[13] << 8);
}

test('createPlayer emits the fixed memory map and exact data payload', () => {
  const player = createPlayer(bitmap, attrsA, attrsB);
  assert.equal(player.origin, 0x8000);
  assert.equal(player.entry, 0x8000);
  assert.equal(player.code.length, 10924);
  assert.deepEqual(player.layout, {
    entry: 0x8000,
    copier: 0x8100,
    copierRet: 0x8700,
    attrsA: 0x8800,
    attrsB: 0x8b00,
    bitmap: 0x9000,
    im2Table: 0xa800,
    im2TableLength: 257,
    irqHandler: 0xaaaa,
    stack: 0xff00,
  });
  assert.deepEqual(player.code.slice(0x100, 0x700), Uint8Array.from({ length: 1536 }, (_, i) => i % 2 ? 0xa0 : 0xed));
  assert.equal(player.code[0x700], 0xc9);
  assert.deepEqual(player.code.slice(0x800, 0xb00), attrsA);
  assert.deepEqual(player.code.slice(0xb00, 0xe00), attrsB);
  assert.deepEqual(player.code.slice(0x1000, 0x2800), bitmap);
  assert.deepEqual(player.code.slice(0x2800, 0x2901), new Uint8Array(257).fill(0xaa));
  assert.deepEqual([...player.code.slice(0x2aaa, 0x2aac)], [0xfb, 0xc9]);
  assert.ok(player.timing.worstCaseLastWriteT < 14335);
});

test('createPlayer rejects invalid arrays and flashing attributes', () => {
  assert.throws(() => createPlayer(new Uint8Array(6143), attrsA, attrsB), /6144/);
  assert.throws(() => createPlayer(bitmap, new Uint8Array(767), attrsB), /768/);
  const flashing = attrsA.slice();
  flashing[27] = 0x80;
  assert.throws(() => createPlayer(bitmap, flashing, attrsB), /FLASH|flashing/i);
  assert.throws(() => createTAP(bitmap, attrsA, flashing), /FLASH|flashing/i);
});

test('createTAP contains four valid blocks and a tokenized autorun program', () => {
  const tap = createTAP(bitmap, attrsA, attrsB);
  const [basicHeader, basicData, codeHeader, codeData] = parseTap(tap);
  assert.equal(parseTap(tap).length, 4);
  assert.equal(basicHeader[0], 0);
  assert.equal(codeHeader[0], 0);
  assert.equal(basicData[0], 0xff);
  assert.equal(codeData[0], 0xff);
  assert.equal(headerName(basicHeader), 'BARVY     ');
  assert.equal(headerName(codeHeader), 'BARVY     ');
  assert.equal(basicHeader[1], 0);
  assert.equal(codeHeader[1], 3);
  assert.equal(headerLength(basicHeader), basicData.length - 2);
  assert.equal(basicHeader[14] | (basicHeader[15] << 8), 10);
  assert.equal(basicHeader[16] | (basicHeader[17] << 8), headerLength(basicHeader));
  assert.equal(headerLength(codeHeader), 10924);
  assert.equal(codeHeader[14] | (codeHeader[15] << 8), 0x8000);
  assert.equal(codeHeader[16] | (codeHeader[17] << 8), 0x8000);
  assert.deepEqual(codeData.slice(1, 1 + 10924), createPlayer(bitmap, attrsA, attrsB).code);
  const program = basicData.slice(1, -1);
  assert.equal(program[0], 0x00);
  assert.equal(program[1], 0x0a); // autostart line 10
  const body = Uint8Array.from([
    0xfd, 0x20, ...Array.from('32767', ch => ch.charCodeAt(0)), 0x0e, 0x00, 0x00, 0xff, 0x7f, 0x00,
    0x3a, 0x20, 0xef, 0x20, 0x22, 0x22, 0x20, 0xaf,
    0x3a, 0x20, 0xf9, 0x20, 0xc0, 0x20, ...Array.from('32768', ch => ch.charCodeAt(0)), 0x0e, 0x00, 0x00, 0x00, 0x80, 0x00,
    0x0d,
  ]);
  assert.equal(program[2] | (program[3] << 8), body.length);
  assert.deepEqual(program.slice(4), body, 'tokenized CLEAR/LOAD/RANDOMIZE USR line, hidden integers, and CR terminator');
  const numbers = [];
  for (let i = 4; i < program.length - 6; i++) {
    if (program[i] === 0x0e) {
      assert.equal(program[i + 1], 0, 'integer exponent marker');
      assert.equal(program[i + 2], 0, 'positive integer sign byte');
      numbers.push(program[i + 3] | (program[i + 4] << 8));
    }
  }
  assert.deepEqual(numbers, [32767, 32768], 'five-byte hidden integers decode as unsigned little-endian 16-bit values');
});

test('createTAP sanitizes and pads the ten-character filename', () => {
  const [, , header] = parseTap(createTAP(bitmap, attrsA, attrsB, 'screen-name-long'));
  assert.equal(headerName(header), 'SCREENNAME');
});

