// Universal (Browser + Node.js) UART daisy-chain expander protocol & 99LED 7-seg encoder.

export const FRAME_SYNC = 0xaa;
export const DEFAULT_BAUD = 4800;

// Wrap N*2 payload bytes into a daisy-chain frame: [0xAA, len, ...payload].
export const encodeFrame = (payload) => {
  const data = payload instanceof Uint8Array ? payload : Uint8Array.from(payload);
  if (data.length < 2 || data.length > 254 || data.length % 2 !== 0) {
    throw new Error(`Payload must be an even number of bytes (2..254), got ${data.length}`);
  }
  const frame = new Uint8Array(data.length + 2);
  frame[0] = FRAME_SYNC;
  frame[1] = data.length;
  frame.set(data, 2);
  return frame;
};

// Standard 7-segment bitmask: bit 0=a, 1=b, 2=c, 3=d, 4=e, 5=f, 6=g.
export const SEG_FONT = {
  '0': 0b0111111,
  '1': 0b0000110,
  '2': 0b1011011,
  '3': 0b1001111,
  '4': 0b1100110,
  '5': 0b1101101,
  '6': 0b1111101,
  '7': 0b0000111,
  '8': 0b1111111,
  '9': 0b1101111,
  'A': 0b1110111,
  'b': 0b1111100,
  'B': 0b1111100,
  'C': 0b0111001,
  'c': 0b1011000,
  'd': 0b1011110,
  'D': 0b1011110,
  'E': 0b1111001,
  'F': 0b1110001,
  'H': 0b1110110,
  'L': 0b0111000,
  'P': 0b1110011,
  'U': 0b0111110,
  '-': 0b1000000,
  '_': 0b0001000,
  ' ': 0b0000000
};

// Exact 99LED PCB bit index (0..15 in b0|b1<<8) for each 5161BS segment.
// Direct port-aligned layout matching sw/main.c:
//   b0[7:0] -> PC7..PC0  (bits 0..7)
//   b1[1:0] -> PA2..PA1  (bits 8..9)
//   b1[7:2] -> PD7..PD2  (bits 10..15)
export const BOARD_99LED_DIGITS = [
  // Left digit (J1/J2 pins 1..5): a=PD5, b=PD4, c=PA1, d=PA2, e=PC0, f=PD6, g=PD7, dp=PC3
  {a: 13, b: 12, c: 8, d: 9, e: 0, f: 14, g: 15, dp: 3},
  // Right digit (J1/J2 pins 6..10): a=PD3, b=PD2, c=PC4, d=PC2, e=PC1, f=PC7, g=PC6, dp=PC5
  {a: 11, b: 10, c: 4, d: 2, e: 1, f: 7, g: 6, dp: 5}
];

const SEG_ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

// Encode a single 99LED board (2 digits + 2 dots) into 2 bytes [b0, b1].
// commonAnode=true: 0 = LED ON, 1 = LED OFF.
export const encodeBoard99Led = (leftChar, rightChar, options = {}) => {
  const {
    leftDot = false,
    rightDot = false,
    commonAnode = true,
    digits = BOARD_99LED_DIGITS
  } = options;

  let active = 0; // bit i = 1 means segment ON
  const chars = [String(leftChar ?? ' '), String(rightChar ?? ' ')];
  const dots = [Boolean(leftDot), Boolean(rightDot)];

  for (let d = 0; d < 2; d++) {
    const ch = chars[d];
    const mask = SEG_FONT[ch] ?? SEG_FONT[ch.toUpperCase()] ?? 0;
    const map = digits[d];
    for (let s = 0; s < 7; s++) {
      if (mask & (1 << s)) active |= (1 << map[SEG_ORDER[s]]);
    }
    if (dots[d]) active |= (1 << map.dp);
  }

  const out = commonAnode ? (~active & 0xffff) : (active & 0xffff);
  return new Uint8Array([out & 0xff, (out >>> 8) & 0xff]);
};

// Parse display string like "12.34.56" or "12:34:56" into chained 99LED payload bytes.
// '.' or ':' attaches a decimal point to the preceding digit.
// rtl=true (default): 99LED boards cascade right-to-left (RX on right, TX on left),
// so the rightmost board consumes the first 2 bytes and the leftmost board the last 2.
export const encodeChain99Led = (text, options = {}) => {
  const {boards, commonAnode = true, rtl = true, digits = BOARD_99LED_DIGITS} = options;
  const cells = [];
  for (const ch of String(text)) {
    if (ch === '.' || ch === ':') {
      if (cells.length > 0) {
        cells[cells.length - 1].dot = true;
      } else {
        cells.push({ch: ' ', dot: true});
      }
    } else {
      cells.push({ch, dot: false});
    }
  }

  const numBoards = boards ?? Math.max(1, Math.ceil(cells.length / 2));
  const payload = new Uint8Array(numBoards * 2);
  for (let b = 0; b < numBoards; b++) {
    const left = cells[b * 2] || {ch: ' ', dot: false};
    const right = cells[b * 2 + 1] || {ch: ' ', dot: false};
    const pair = encodeBoard99Led(left.ch, right.ch, {
      leftDot: left.dot,
      rightDot: right.dot,
      commonAnode,
      digits
    });
    const idx = rtl ? (numBoards - 1 - b) : b;
    payload[idx * 2] = pair[0];
    payload[idx * 2 + 1] = pair[1];
  }
  return payload;
};

// Browser Web Serial API transport (compatible with WCH-LinkE CDC-ACM UART).
export const openWebSerial = async (options = {}) => {
  const {port: givenPort, baudRate = DEFAULT_BAUD, filters} = options;
  let port = givenPort;
  if (!port) {
    if (typeof navigator === 'undefined' || !navigator.serial) {
      throw new Error('Web Serial API (navigator.serial) is not available in this environment');
    }
    port = await navigator.serial.requestPort(filters ? {filters} : {});
  }
  await port.open({baudRate, dataBits: 8, stopBits: 1, parity: 'none'});
  const writer = port.writable.getWriter();

  const write = async (bytes) => {
    const u8 = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
    await writer.write(u8);
  };

  const sendPayload = (payload) => write(encodeFrame(payload));

  const close = async () => {
    try { writer.releaseLock(); } catch { /* ignore */ }
    await port.close();
  };

  return {port, baudRate, write, sendPayload, close};
};
