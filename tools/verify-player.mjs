import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { Z80 } from './emulator/node_modules/z80-emulator/dist/index.js';
import { createTAP } from '../docs/tap.mjs';

const FRAME_T = 69888;
const SCREEN_BITMAP = 0x4000;
const SCREEN_ATTRS = 0x5800;
const ATTRIBUTE_COUNT = 768;
const ACTIVE_START_T = 14335;
const VERIFY_IRQS = 6;

function parseTap(tap) {
  const blocks = [];
  let offset = 0;
  while (offset < tap.length) {
    assert.ok(offset + 2 <= tap.length, 'TAP block length word is present');
    const length = tap[offset] | (tap[offset + 1] << 8);
    offset += 2;
    assert.ok(length >= 2 && offset + length <= tap.length, 'TAP block is complete');
    const bytes = tap.slice(offset, offset + length);
    assert.equal(bytes.reduce((xor, byte) => xor ^ byte, 0), 0, 'TAP block checksum is zero');
    blocks.push(bytes);
    offset += length;
  }
  assert.equal(blocks.length, 4, 'TAP has BASIC header/data and CODE header/data');
  return blocks;
}

function payloadFromTap(blocks) {
  const [basicHeader, basicData, codeHeader, codeData] = blocks;
  assert.equal(basicHeader[0], 0x00);
  assert.equal(basicData[0], 0xff);
  assert.equal(codeHeader[0], 0x00);
  assert.equal(codeHeader[1], 3);
  assert.equal(codeData[0], 0xff);
  const length = codeHeader[12] | (codeHeader[13] << 8);
  const origin = codeHeader[14] | (codeHeader[15] << 8);
  assert.equal(origin, 0x8000);
  assert.equal(codeHeader[16] | (codeHeader[17] << 8), 0x8000);
  assert.equal(codeData.length, length + 2); // flag and checksum surround the payload
  return codeData.slice(1, -1);
}

function fixture(length, seed) {
  return Uint8Array.from({ length }, (_, i) => (seed + i * 37 + (i >>> 4)) & 0x7f);
}

const bitmap = fixture(6144, 17);
const attrsA = fixture(768, 9);
const attrsB = fixture(768, 91);
const tap = createTAP(bitmap, attrsA, attrsB, 'VERIFY');
const payload = payloadFromTap(parseTap(tap));
assert.equal(payload.length, 10924);

const memory = new Uint8Array(65536);
memory.set(payload, 0x8000);
const writes = [];
const hal = {
  tStateCount: 0,
  readMemory(address) { return memory[address & 0xffff]; },
  writeMemory(address, value) {
    address &= 0xffff;
    value &= 0xff;
    memory[address] = value;
    if (address >= SCREEN_ATTRS && address < SCREEN_ATTRS + ATTRIBUTE_COUNT) {
      writes.push({ address, value, tState: hal.tStateCount });
    }
  },
  contendMemory() {},
  readPort() { return 0xff; },
  writePort() {},
  contendPort() {},
};
const cpu = new Z80(hal);
cpu.reset();
cpu.regs.pc = 0x8000;
cpu.regs.sp = 0xff00;

let nextIRQ = FRAME_T;
let activeIRQ = null;
const irqRecords = [];
function runInstruction() {
  const oldT = hal.tStateCount;
  cpu.step();
  assert.ok(hal.tStateCount > oldT, `instruction at ${(cpu.regs.pc - 1) & 0xffff}`);
  while (hal.tStateCount >= nextIRQ) {
    const scheduledT = nextIRQ;
    nextIRQ += FRAME_T;
    if (cpu.regs.iff1 !== 0) {
      if (activeIRQ) irqRecords.push(activeIRQ);
      const startT = hal.tStateCount;
      const wasHalted = cpu.regs.halted !== 0;
      cpu.maskableInterrupt();
      activeIRQ = {
        index: irqRecords.length,
        scheduledT,
        startT,
        phaseT: startT - scheduledT,
        wasHalted,
        writes: [],
      };
    } else {
      cpu.maskableInterrupt(); // disabled interrupts are deliberately ignored
    }
  }
  if (activeIRQ && writes.length > 0) {
    const captured = writes.splice(0, writes.length);
    activeIRQ.writes.push(...captured);
  } else {
    writes.length = 0; // discard initialization attribute writes
  }
}

for (let index = 0; index < VERIFY_IRQS; index++) {
  let steps = 0;
  while (!activeIRQ || activeIRQ.index < index || activeIRQ.writes.length < ATTRIBUTE_COUNT) {
    runInstruction();
    steps++;
    assert.ok(steps < 500000, `IRQ ${index + 1} reaches its full copy`);
  }
  assert.equal(cpu.regs.pc, 0x8700, 'PC is just after the final unrolled LDI');
  assert.equal(cpu.regs.bc, 0, 'BC is zero after copying 768 bytes');
  assert.equal(activeIRQ.writes.length, ATTRIBUTE_COUNT, 'exactly 768 attribute writes occurred');
  const expected = index % 2 === 0 ? attrsA : attrsB;
  assert.equal(activeIRQ.writes[0].address, SCREEN_ATTRS);
  assert.equal(activeIRQ.writes.at(-1).address, SCREEN_ATTRS + ATTRIBUTE_COUNT - 1);
  for (let i = 0; i < ATTRIBUTE_COUNT; i++) {
    assert.equal(activeIRQ.writes[i].address, SCREEN_ATTRS + i, `attribute write order ${i}`);
    assert.equal(activeIRQ.writes[i].value, expected[i], `attribute value ${i} on IRQ ${index + 1}`);
  }
  activeIRQ.copyCompleteT = activeIRQ.writes.at(-1).tState;
  activeIRQ.copyTFromFrameStart = activeIRQ.copyCompleteT - activeIRQ.scheduledT;
  activeIRQ.maxWriteTFromFrameStart = Math.max(...activeIRQ.writes.map(write => write.tState - activeIRQ.scheduledT));
  activeIRQ.copyTFromIRQDispatch = activeIRQ.copyCompleteT - activeIRQ.startT;
  activeIRQ.stepsToCopy = steps;
}

assert.deepEqual(memory.slice(SCREEN_BITMAP, SCREEN_BITMAP + bitmap.length), bitmap, 'screen bitmap remains unchanged');
assert.deepEqual(memory.slice(SCREEN_ATTRS, SCREEN_ATTRS + ATTRIBUTE_COUNT), attrsB, 'sixth IRQ leaves plane B on screen');
assert.equal(memory[0xa800], 0xaa);
assert.equal(memory[0xa900], 0xaa);
assert.deepEqual([...memory.slice(0xaaaa, 0xaaac)], [0xfb, 0xc9]);
assert.ok(irqRecords.concat(activeIRQ).every(record => record.wasHalted), 'each interrupt releases a HALT');
for (const record of irqRecords.concat(activeIRQ)) {
  assert.equal(record.writes.length, ATTRIBUTE_COUNT);
  assert.ok(record.copyTFromFrameStart < ACTIVE_START_T, `last attribute write at T=${record.copyTFromFrameStart}`);
}

const report = {
  emulator: 'z80-emulator@2.3.0',
  emulatorMethod: 'third-party Z80.step() instruction execution with HAL callbacks and frame-scheduled maskable IM 2 interrupts',
  scope: 'TAP structure plus CPU execution from 8000h; no Spectrum ROM/loader or ULA contention model',
  tapBytes: tap.length,
  loadedCodeBytes: payload.length,
  irqCount: VERIFY_IRQS,
  frameT: FRAME_T,
  activeDisplayStartT: ACTIVE_START_T,
  screenBitmapUnchanged: true,
  screenAttributesAfterSixthIRQ: 'B',
  copies: irqRecords.concat(activeIRQ).map(record => ({
    irq: record.index + 1,
    plane: record.index % 2 === 0 ? 'A' : 'B',
    interruptPhaseT: record.phaseT,
    irqDispatchT: record.startT,
    firstWriteTFromFrameStart: record.writes[0].tState - record.scheduledT,
    lastWriteTFromFrameStart: record.maxWriteTFromFrameStart,
    lastWriteTFromDispatch: record.copyTFromIRQDispatch,
    writes: record.writes.length,
    firstAddress: `0x${record.writes[0].address.toString(16).padStart(4, '0')}`,
    lastAddress: `0x${record.writes.at(-1).address.toString(16).padStart(4, '0')}`,
    bcAfterLDI: cpu.regs.bc,
  })),
};
await writeFile(new URL('../artifacts/player-verification.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));

