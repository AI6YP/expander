// Node.js transport adapters for WCH-LinkE (WebUSB via `usb`) and UART serial (/dev/ttyACM*).
import {execFileSync} from 'node:child_process';
import {open, readdir, readFile} from 'node:fs/promises';
import {extname, join} from 'node:path';
import {WebUSB} from 'usb';
import {wchlink, WCH_LINK_FILTERS, parseIntelHex} from './wchlink.js';
import {DEFAULT_BAUD, encodeFrame} from './uart.js';

const fmtHex4 = (n) => '0x' + n.toString(16).padStart(4, '0');

export const setEndpointTimeouts = (device, ms) => {
  for (const iface of device.device?.interfaces || []) {
    for (const ep of iface.endpoints || []) {
      ep.timeout = ms;
    }
  }
};

// Patch node-usb WebUSBDevice:
// 1. USB reset on open resyncs WCH-LinkE endpoint data toggles on Linux.
// 2. Bounded endpoint timeouts cancel libusb URBs cleanly during probing and close().
const prepareNodeWebUsbDevice = (device) => {
  const origOpen = device.open.bind(device);
  device.open = async () => {
    await origOpen();
    try { await device.reset(); } catch { /* ignore if unsupported */ }
  };

  const origClaim = device.claimInterface.bind(device);
  device.claimInterface = async (n) => {
    await origClaim(n);
    setEndpointTimeouts(device, 140);
  };

  const origAlt = device.selectAlternateInterface.bind(device);
  device.selectAlternateInterface = async (n, a) => {
    await origAlt(n, a);
    setEndpointTimeouts(device, 140);
  };

  return device;
};

export const listWchDevices = async (filters = WCH_LINK_FILTERS) => {
  const webusb = new WebUSB({allowAllDevices: true});
  const all = await webusb.getDevices();
  return all
    .filter((d) => filters.some((f) => (
      (!f.vendorId || d.vendorId === f.vendorId) &&
      (!f.productId || d.productId === f.productId) &&
      (!f.serialNumber || d.serialNumber === f.serialNumber)
    )))
    .map((d) => ({
      vendorId: fmtHex4(d.vendorId),
      productId: fmtHex4(d.productId),
      manufacturer: d.manufacturerName || '',
      product: d.productName || '',
      serial: d.serialNumber || ''
    }));
};

export const openWchLink = async (options = {}) => {
  const {filters = WCH_LINK_FILTERS, onProgress = () => {}} = options;
  const webusb = new WebUSB({allowAllDevices: true});
  let device;
  try {
    device = await webusb.requestDevice({filters});
  } catch {
    const desc = filters
      .map((f) => `${f.vendorId ? fmtHex4(f.vendorId) : '*'}:${f.productId ? fmtHex4(f.productId) : '*'}`)
      .join(', ');
    throw new Error(`No WCH-LinkE USB device found (filters: ${desc})`);
  }

  prepareNodeWebUsbDevice(device);
  const raw = await wchlink({device, onProgress});

  // Automatically coordinate libusb endpoint timeouts with wchlink methods.
  return {
    device,
    programmerInfo: async () => {
      setEndpointTimeouts(device, 250);
      return raw.programmerInfo();
    },
    chipInfo: async () => {
      setEndpointTimeouts(device, 3000);
      return raw.chipInfo();
    },
    nrstAsGpio: async () => {
      setEndpointTimeouts(device, 3000);
      return raw.nrstAsGpio();
    },
    writeImage: async (bin) => {
      setEndpointTimeouts(device, 3000);
      return raw.writeImage(bin);
    },
    unbrick: async (family) => {
      setEndpointTimeouts(device, 3000);
      return raw.unbrick(family);
    },
    reboot: async () => {
      setEndpointTimeouts(device, 3000);
      return raw.reboot();
    },
    close: () => raw.close()
  };
};

export const loadFirmwareFile = async (filePath) => {
  const buf = await readFile(filePath);
  const ext = extname(filePath).toLowerCase();
  if (ext === '.hex' || ext === '.ihex') {
    return parseIntelHex(buf.toString('utf8'));
  }
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
};

export const findWchSerialPort = async () => {
  const byId = '/dev/serial/by-id';
  try {
    const entries = await readdir(byId);
    const match = entries.find((e) => /WCH-Link/i.test(e));
    if (match) return join(byId, match);
  } catch { /* ignore */ }
  throw new Error('No WCH-Link serial port found in /dev/serial/by-id (specify --port)');
};

// Persistent Node.js serial connection (holds fd open while configuring stty so
// Linux cdc_acm keeps the configured baud rate across writes).
export const openNodeSerial = async (options = {}) => {
  const {port: givenPort, baudRate = DEFAULT_BAUD} = options;
  if (!Number.isInteger(baudRate) || baudRate <= 0) {
    throw new Error(`Invalid baudRate: ${baudRate}`);
  }
  const port = givenPort || await findWchSerialPort();
  const fh = await open(port, 'r+');
  try {
    execFileSync('stty', [
      '-F', port, String(baudRate),
      'raw', '-echo', '-echoe', '-echok', '-echoctl', '-echoke',
      'cs8', '-cstopb', '-parenb', '-crtscts', '-hupcl'
    ]);
  } catch (err) {
    await fh.close();
    throw err;
  }

  let closed = false;
  let lastTxEnd = 0;

  const write = async (bytes) => {
    if (closed) throw new Error('Serial port is closed');
    const u8 = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
    await fh.write(u8);
    const txMs = Math.ceil((u8.length * 11 * 1000) / baudRate) + 15;
    lastTxEnd = Math.max(Date.now(), lastTxEnd) + txMs;
  };

  const sendPayload = (payload) => write(encodeFrame(payload));

  const drain = async () => {
    const wait = lastTxEnd - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  };

  const close = async () => {
    if (closed) return;
    closed = true;
    await drain();
    await fh.close();
  };

  return {port, baudRate, write, sendPayload, drain, close};
};
