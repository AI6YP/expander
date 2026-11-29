#!/usr/bin/env node
// Node.js hh:mm:ss digital watch example for chained 99LED boards over WCH-LinkE UART.
// Usage:
//   ./examples/watch.js              # 3 boards: HH:MM:SS (6 digits)
//   ./examples/watch.js --boards 2   # 2 boards: HH:MM (4 digits)
//   ./examples/watch.js --boards 1   # 1 board:  SS (2 digits)

import {parseArgs} from 'node:util';
import {DEFAULT_BAUD, encodeChain99Led} from '../lib/index.js';
import {openNodeSerial} from '../lib/node.js';

const USAGE = `Usage: watch.js [options]

Options:
  --boards <1|2|3>   Number of chained 99LED boards (default: 3 -> HH:MM:SS)
  --port <dev>       Serial device (default: auto-detect WCH-Link)
  --baud <rate>      UART baud rate (default: ${DEFAULT_BAUD})
  --no-blink         Keep separator dots steady ON instead of blinking at 1 Hz
  -q, --quiet        Do not print time to stdout
  -h, --help         Show this help
`;

const pad2 = (n) => String(n).padStart(2, '0');

const formatClock = (date, boards, dotOn) => {
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  const sep = dotOn ? '.' : '';

  if (boards === 1) return `${ss}${sep}`;
  if (boards === 2) return `${hh}${sep}${mm}`;
  return `${hh}${sep}${mm}${sep}${ss}`;
};

const main = async () => {
  const {values} = parseArgs({
    options: {
      boards: {type: 'string', default: '3'},
      port: {type: 'string'},
      baud: {type: 'string', default: String(DEFAULT_BAUD)},
      'no-blink': {type: 'boolean', default: false},
      quiet: {type: 'boolean', short: 'q', default: false},
      help: {type: 'boolean', short: 'h', default: false}
    }
  });

  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }

  const boards = Number.parseInt(values.boards, 10);
  if (!Number.isInteger(boards) || boards < 1 || boards > 127) {
    throw new Error(`Invalid --boards: ${values.boards}`);
  }
  const baudRate = Number.parseInt(values.baud, 10);
  const blink = !values['no-blink'];

  const serial = await openNodeSerial({port: values.port, baudRate});
  if (!values.quiet) {
    console.error(`Watch running on ${serial.port} @ ${serial.baudRate} 8N1 (${boards} board${boards > 1 ? 's' : ''}). Ctrl+C to stop.`);
  }

  let stopped = false;
  let timer = null;

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (timer) clearTimeout(timer);
    if (!values.quiet) process.stdout.write('\n');
    await serial.close();
  };

  process.on('SIGINT', () => { stop().catch(() => {}); });
  process.on('SIGTERM', () => { stop().catch(() => {}); });

  const tick = async () => {
    if (stopped) return;
    const now = new Date();
    const dotOn = !blink || (now.getSeconds() % 2 === 0);
    const display = formatClock(now, boards, dotOn);
    const payload = encodeChain99Led(display, {boards});

    await serial.sendPayload(payload);

    if (!values.quiet) {
      const hh = pad2(now.getHours());
      const mm = pad2(now.getMinutes());
      const ss = pad2(now.getSeconds());
      const sep = dotOn ? ':' : ' ';
      process.stdout.write(`\r${hh}${sep}${mm}${sep}${ss}  [${display.padEnd(boards * 2 + 2)}]`);
    }

    if (!stopped) {
      const delay = 1000 - (Date.now() % 1000);
      timer = setTimeout(() => {
        tick().catch((err) => {
          console.error(`\nError: ${err.message}`);
          stop().catch(() => {});
          process.exitCode = 1;
        });
      }, delay);
    }
  };

  await tick();
};

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
});
