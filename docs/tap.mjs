const BITMAP_LENGTH = 6144;
const ATTR_LENGTH = 768;
const ORIGIN = 0x8000;
const IMAGE_END = 0xaaac;

const LAYOUT = Object.freeze({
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

function requireBytes(value, length, label) {
  if (!(value instanceof Uint8Array)) throw new TypeError(`${label} must be a Uint8Array`);
  if (value.length !== length) throw new RangeError(`${label} must contain exactly ${length} bytes`);
}

function validateInputs(bitmap, attrsA, attrsB) {
  requireBytes(bitmap, BITMAP_LENGTH, 'bitmap');
  requireBytes(attrsA, ATTR_LENGTH, 'attrsA');
  requireBytes(attrsB, ATTR_LENGTH, 'attrsB');
  if (attrsA.some(value => value & 0x80) || attrsB.some(value => value & 0x80)) {
    throw new RangeError('FLASH/flashing attributes are unsupported');
  }
}

function put(bytes, address, ...values) {
  const offset = address - ORIGIN;
  bytes.set(values, offset);
}

function putWord(bytes, address, value) {
  put(bytes, address, value & 0xff, value >>> 8);
}

function u16(value) {
  return [value & 0xff, value >>> 8];
}

/** Build the ROM-free Z80 payload loaded at 8000h by the TAP CODE block. */
export function createPlayer(bitmap, attrsA, attrsB) {
  validateInputs(bitmap, attrsA, attrsB);
  const code = new Uint8Array(IMAGE_END - ORIGIN);

  // Entry: DI; stack; black border; copy initial bitmap and attributes.
  put(code, 0x8000, 0xf3); // DI
  put(code, 0x8001, 0x31, ...u16(LAYOUT.stack)); // LD SP,FF00h
  put(code, 0x8004, 0xaf); // XOR A
  put(code, 0x8005, 0xd3, 0xfe); // OUT (FEh),A
  put(code, 0x8007, 0x21, ...u16(LAYOUT.bitmap)); // LD HL,9000h
  put(code, 0x800a, 0x11, 0x00, 0x40); // LD DE,4000h
  put(code, 0x800d, 0x01, 0x00, 0x18); // LD BC,1800h
  put(code, 0x8010, 0xed, 0xb0); // LDIR
  put(code, 0x8012, 0x21, ...u16(LAYOUT.attrsA)); // LD HL,8800h
  put(code, 0x8015, 0x11, 0x00, 0x58); // LD DE,5800h
  put(code, 0x8018, 0x01, 0x00, 0x03); // LD BC,0300h
  put(code, 0x801b, 0xed, 0xb0); // LDIR
  put(code, 0x801d, 0x3e, 0xa8); // LD A,A8h
  put(code, 0x801f, 0xed, 0x47); // LD I,A
  put(code, 0x8021, 0xed, 0x5e); // IM 2
  put(code, 0x8023, 0xfb); // EI

  // Every copy starts after HALT, so the Spectrum interrupt releases it.
  const loop = 0x8024;
  put(code, loop, 0x76); // HALT
  put(code, loop + 1, 0x21, ...u16(LAYOUT.attrsA)); // LD HL,8800h
  put(code, loop + 4, 0x11, 0x00, 0x58); // LD DE,5800h
  put(code, loop + 7, 0x01, 0x00, 0x03); // LD BC,0300h
  put(code, loop + 10, 0xcd, ...u16(LAYOUT.copier)); // CALL 8100h
  put(code, loop + 13, 0x76); // HALT
  put(code, loop + 14, 0x21, ...u16(LAYOUT.attrsB)); // LD HL,8B00h
  put(code, loop + 17, 0x11, 0x00, 0x58); // LD DE,5800h
  put(code, loop + 20, 0x01, 0x00, 0x03); // LD BC,0300h
  put(code, loop + 23, 0xcd, ...u16(LAYOUT.copier)); // CALL 8100h
  put(code, loop + 26, 0xc3, ...u16(loop)); // JP loop

  // Unrolled fixed-cost copier: exactly 768 LDI instructions and a RET.
  for (let i = 0; i < ATTR_LENGTH; i++) put(code, LAYOUT.copier + 2 * i, 0xed, 0xa0);
  put(code, LAYOUT.copierRet, 0xc9);
  code.set(attrsA, LAYOUT.attrsA - ORIGIN);
  code.set(attrsB, LAYOUT.attrsB - ORIGIN);
  code.set(bitmap, LAYOUT.bitmap - ORIGIN);
  code.fill(0xaa, LAYOUT.im2Table - ORIGIN, LAYOUT.im2Table - ORIGIN + LAYOUT.im2TableLength);
  put(code, LAYOUT.irqHandler, 0xfb, 0xc9); // EI; RET

  const timing = Object.freeze({
    frameT: 69888,
    activeDisplayStartT: 14335,
    ldiCount: ATTR_LENGTH,
    ldiT: 16,
    copyT: ATTR_LENGTH * 16,
    worstCaseLastWriteT: 3 + 19 + 4 + 10 + 30 + 17 + ATTR_LENGTH * 16,
    minimumActiveDisplayMarginT: 14335 - (3 + 19 + 4 + 10 + 30 + 17 + ATTR_LENGTH * 16),
  });
  return { origin: ORIGIN, entry: LAYOUT.entry, code, layout: LAYOUT, timing };
}

function tapBlock(payload) {
  let checksum = 0;
  for (const byte of payload) checksum ^= byte;
  const body = Uint8Array.from([...payload, checksum]);
  return Uint8Array.from([...u16(body.length), ...body]);
}

function makeHeader(type, name, dataLength, parameter1, parameter2) {
  const filename = new Uint8Array(10).fill(0x20);
  const normalized = String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 10);
  filename.set(Array.from(normalized, ch => ch.charCodeAt(0)));
  return tapBlock(Uint8Array.from([0x00, type, ...filename, ...u16(dataLength), ...u16(parameter1), ...u16(parameter2)]));
}

function makeBasicProgram() {
  const bytes = [];
  const ascii = text => bytes.push(...Array.from(text, ch => ch.charCodeAt(0)));
  const number = (text, low, high) => {
    ascii(text);
    bytes.push(0x0e, 0x00, 0x00, low, high, 0x00);
  };
  bytes.push(0xfd); // CLEAR
  ascii(' ');
  number('32767', 0xff, 0x7f);
  bytes.push(0x3a, 0x20, 0xef, 0x20, 0x22, 0x22, 0x20, 0xaf); // : LOAD "" CODE
  bytes.push(0x3a, 0x20, 0xf9, 0x20, 0xc0, 0x20); // : RANDOMIZE USR
  number('32768', 0x00, 0x80);
  bytes.push(0x0d);
  const line = Uint8Array.from([0x00, 0x0a, ...u16(bytes.length), ...bytes]);
  return line;
}

/** Create standard four-block TAP: BASIC header/data then CODE header/data. */
export function createTAP(bitmap, attrsA, attrsB, name = 'BARVY') {
  const player = createPlayer(bitmap, attrsA, attrsB);
  const basic = makeBasicProgram();
  const basicHeader = makeHeader(0, name, basic.length, 10, basic.length);
  const basicData = tapBlock(Uint8Array.from([0xff, ...basic]));
  const codeHeader = makeHeader(3, name, player.code.length, player.origin, 0x8000);
  const codeData = tapBlock(Uint8Array.from([0xff, ...player.code]));
  const blocks = [basicHeader, basicData, codeHeader, codeData];
  const result = new Uint8Array(blocks.reduce((sum, block) => sum + block.length, 0));
  let offset = 0;
  for (const block of blocks) {
    result.set(block, offset);
    offset += block.length;
  }
  return result;
}

