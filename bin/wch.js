#!/usr/bin/env node

import {parseArgs} from 'node:util';
import {
  WCH_LINK_FILTERS,
  DEFAULT_BAUD,
  encodeFrame,
  encodeChain99Led
} from '../lib/index.js';
import {
  listWchDevices,
  openWchLink,
  loadFirmwareFile,
  openNodeSerial
} from '../lib/node.js';

const USAGE = `Usage: wch <command> [options]

Commands:
  info                 Show WCH-LinkE programmer and target MCU info (default)
  flash <file>         Flash .bin or .hex image to MCU, verify, and reboot
  nrst-gpio            Configure NRST pin as GPIO (clears read-protect, mass-erases)
  unbrick [002|003]    Power-off mass-erase unbrick via WCH-LinkE (default: 002)
  reboot               Reset and resume target MCU
  send <hex...>        Send UART frame (0xAA <len> <bytes...>) via WCH-LinkE TX
  show <text>          Display digits/dots on chained 99LED boards (e.g. "12.34.56")
  list                 List connected WCH-Link USB devices

Options:
  -D, --nrst-gpio      Run nrst-gpio before flashing (for flash command)
  --port <dev>         Serial device for send/show (default: auto-detect WCH-Link)
  --baud <rate>        UART baud rate (default: ${DEFAULT_BAUD})
  --boards <n>         Number of chained 99LED boards for show (default: auto)
  --raw                Send raw bytes without 0xAA <len> header (for send)
  --vid <hex>          USB Vendor ID (default: 0x1a86)
  --pid <hex>          USB Product ID (default: 0x8010 / 0x8012)
  --serial <str>       Match USB device serial number
  --json               Output JSON (for info and list)
  -q, --quiet          Suppress progress output
  -h, --help           Show this help
`;

const parseHexId = (val, name) => {
  const n = Number.parseInt(val, 16);
  if (!Number.isInteger(n) || n < 0 || n > 0xffff) {
    throw new Error(`Invalid ${name}: ${val}`);
  }
  return n;
};

const parseHexBytes = (args) => {
  const out = [];
  for (const arg of args) {
    const clean = arg.replace(/^0x/i, '').replace(/[:\-_]/g, '');
    if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
      throw new Error(`Invalid hex argument: ${arg}`);
    }
    for (let i = 0; i < clean.length; i += 2) {
      out.push(Number.parseInt(clean.slice(i, i + 2), 16));
    }
  }
  return Uint8Array.from(out);
};

const buildFilters = (values) => {
  if (values.vid || values.pid || values.serial) {
    const f = {};
    if (values.vid) f.vendorId = parseHexId(values.vid, '--vid');
    if (values.pid) f.productId = parseHexId(values.pid, '--pid');
    if (values.serial) f.serialNumber = values.serial;
    return [f];
  }
  return WCH_LINK_FILTERS;
};

const makeProgressLogger = (quiet) => {
  if (quiet) return () => {};
  let lastWasBar = false;
  return ({phase, done, total}) => {
    if (typeof done === 'number' && typeof total === 'number' && total > 0) {
      const pct = Math.round((done / total) * 100);
      const width = 24;
      const filled = Math.round((done / total) * width);
      const bar = '#'.repeat(filled) + '-'.repeat(width - filled);
      process.stderr.write(`\r${phase}: [${bar}] ${done}/${total} (${pct}%)`);
      lastWasBar = true;
      if (done === total) {
        process.stderr.write('\n');
        lastWasBar = false;
      }
    } else if (phase) {
      if (lastWasBar) {
        process.stderr.write('\n');
        lastWasBar = false;
      }
      process.stderr.write(`${phase}\n`);
    }
  };
};

const cmdList = async (filters, asJson) => {
  const items = await listWchDevices(filters);
  if (asJson) {
    console.log(JSON.stringify(items, null, 2));
    return;
  }
  if (items.length === 0) {
    console.log('No WCH-Link USB devices found.');
    return;
  }
  for (const d of items) {
    const ser = d.serial ? ` serial=${d.serial}` : '';
    console.log(`${d.vendorId}:${d.productId}  ${d.manufacturer} ${d.product}${ser}`.trim());
  }
};

const cmdInfo = async (filters, {asJson, quiet}) => {
  const link = await openWchLink({filters, onProgress: makeProgressLogger(quiet || asJson)});
  try {
    const programmer = await link.programmerInfo();
    let chip = null;
    let chipError = null;
    try {
      chip = await link.chipInfo();
      try { await link.reboot(); } catch { /* ignore */ }
    } catch (e) {
      chipError = e.message;
    }

    if (asJson) {
      console.log(JSON.stringify({programmer, chip, ...(chipError ? {chipError} : {})}, null, 2));
      return;
    }

    console.log(`Programmer: ${programmer.name} v${programmer.version} (type 0x${programmer.typeCode.toString(16)})`);
    if (chip) {
      console.log(`Target:     ${chip.name} (${chip.flashSize} bytes flash)`);
      console.log(`UUID:       ${chip.uuid}`);
      console.log(`Chip type:  ${chip.type}`);
      console.log(`Protected:  ${chip.protected ? 'yes' : 'no'}`);
    } else {
      console.log(`Target:     not detected (${chipError})`);
    }
  } finally {
    await link.close();
  }
};

const cmdNrstGpio = async (filters, {quiet}) => {
  const link = await openWchLink({filters, onProgress: makeProgressLogger(quiet)});
  try {
    await link.nrstAsGpio();
    if (!quiet) console.log('NRST configured as GPIO (flash erased, read-protection cleared).');
  } finally {
    await link.close();
  }
};

const cmdUnbrick = async (target, filters, {quiet}) => {
  const family = target === '003' || target === 'ch32v003' ? 0x09 : 0x4e;
  const link = await openWchLink({filters, onProgress: makeProgressLogger(quiet)});
  try {
    await link.unbrick(family);
    const chip = await link.chipInfo();
    if (!quiet) {
      console.log(`Unbricked: ${chip.name} (${chip.flashSize} bytes, UUID ${chip.uuid})`);
    }
  } finally {
    await link.close();
  }
};

const cmdReboot = async (filters, {quiet}) => {
  const link = await openWchLink({filters, onProgress: makeProgressLogger(quiet)});
  try {
    await link.chipInfo();
    await link.reboot();
    if (!quiet) console.log('Target MCU rebooted.');
  } finally {
    await link.close();
  }
};

const cmdSend = async (args, {port, baud, raw, quiet}) => {
  if (args.length === 0) {
    throw new Error('Missing hex bytes. Usage: wch send <hex...> (e.g. wch send 00 00)');
  }
  const payload = parseHexBytes(args);
  const frame = raw ? payload : encodeFrame(payload);
  const baudRate = baud ? Number.parseInt(baud, 10) : DEFAULT_BAUD;

  const serial = await openNodeSerial({port, baudRate});
  try {
    await serial.write(frame);
  } finally {
    await serial.close();
  }

  if (!quiet) {
    const hexStr = Array.from(frame, (b) => b.toString(16).padStart(2, '0')).join(' ');
    console.log(`TX ${serial.port} @ ${serial.baudRate} 8N1 (${frame.length} B): ${hexStr}`);
  }
};

const cmdShow = async (text, {port, baud, boards, quiet}) => {
  if (text === undefined) {
    throw new Error('Missing text. Usage: wch show <text> (e.g. wch show 42 or wch show 12.34.56)');
  }
  const numBoards = boards ? Number.parseInt(boards, 10) : undefined;
  const payload = encodeChain99Led(text, {boards: numBoards});
  const frame = encodeFrame(payload);
  const baudRate = baud ? Number.parseInt(baud, 10) : DEFAULT_BAUD;

  const serial = await openNodeSerial({port, baudRate});
  try {
    await serial.write(frame);
  } finally {
    await serial.close();
  }

  if (!quiet) {
    const hexStr = Array.from(frame, (b) => b.toString(16).padStart(2, '0')).join(' ');
    console.log(`SHOW "${text}" -> ${serial.port} @ ${serial.baudRate}: ${hexStr}`);
  }
};

const cmdFlash = async (filePath, filters, {nrstGpio, quiet}) => {
  if (!filePath) {
    throw new Error('Missing firmware file path. Usage: wch flash <file>');
  }
  const bin = await loadFirmwareFile(filePath);
  if (bin.length === 0) {
    throw new Error(`Firmware file is empty: ${filePath}`);
  }

  const link = await openWchLink({filters, onProgress: makeProgressLogger(quiet)});
  try {
    const prog = await link.programmerInfo();
    const chip = await link.chipInfo();

    if (!quiet) {
      console.error(`Programmer: ${prog.name} v${prog.version}`);
      console.error(`Target:     ${chip.name} (${chip.flashSize} bytes, UUID ${chip.uuid})`);
      console.error(`Image:      ${filePath} (${bin.length} bytes)`);
    }

    if (bin.length > chip.flashSize) {
      throw new Error(`Image size (${bin.length} bytes) exceeds target flash (${chip.flashSize} bytes)`);
    }

    if (nrstGpio) {
      await link.nrstAsGpio();
    } else if (chip.protected) {
      throw new Error('Target flash is read-protected. Re-run with --nrst-gpio (-D) to unlock and erase.');
    }

    await link.writeImage(bin);
  } finally {
    await link.close();
  }
};

const main = async () => {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      help: {type: 'boolean', short: 'h', default: false},
      'nrst-gpio': {type: 'boolean', short: 'D', default: false},
      port: {type: 'string'},
      baud: {type: 'string'},
      boards: {type: 'string'},
      raw: {type: 'boolean', default: false},
      vid: {type: 'string'},
      pid: {type: 'string'},
      serial: {type: 'string'},
      json: {type: 'boolean', default: false},
      quiet: {type: 'boolean', short: 'q', default: false}
    }
  });

  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }

  const cmd = positionals[0] || 'info';
  const filters = buildFilters(values);

  switch (cmd) {
    case 'list':
    case 'ls':
      await cmdList(filters, values.json);
      break;
    case 'info':
      await cmdInfo(filters, {asJson: values.json, quiet: values.quiet});
      break;
    case 'nrst-gpio':
    case 'unlock':
      await cmdNrstGpio(filters, {quiet: values.quiet});
      break;
    case 'unbrick':
      await cmdUnbrick(positionals[1], filters, {quiet: values.quiet});
      break;
    case 'reboot':
    case 'reset':
      await cmdReboot(filters, {quiet: values.quiet});
      break;
    case 'send':
    case 'tx':
      await cmdSend(positionals.slice(1), {
        port: values.port,
        baud: values.baud,
        raw: values.raw,
        quiet: values.quiet
      });
      break;
    case 'show':
      await cmdShow(positionals[1], {
        port: values.port,
        baud: values.baud,
        boards: values.boards,
        quiet: values.quiet
      });
      break;
    case 'flash':
    case 'write':
      await cmdFlash(positionals[1], filters, {nrstGpio: values['nrst-gpio'], quiet: values.quiet});
      break;
    default:
      throw new Error(`Unknown command: ${cmd}\n\n${USAGE}`);
  }
};

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
});
