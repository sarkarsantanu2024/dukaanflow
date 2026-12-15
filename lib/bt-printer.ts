/**
 * PRINTING THE BILL ON A SMALL BLUETOOTH RECEIPT PRINTER.
 *
 * The ₹1,000–2,000 thermal printers sold to Indian shops speak ESC/POS. Their
 * own fonts have no Bengali or Devanagari, so the bill is not sent as text: it
 * is drawn exactly as the PDF is (`drawBill`), turned into black and white
 * dots, and sent as a picture (ESC/POS "GS v 0"). Every script prints, and the
 * receipt looks like the PDF the customer would otherwise get on WhatsApp.
 *
 * WEB BLUETOOTH REACHES ONLY BLUETOOTH LOW ENERGY. Most recent printers offer
 * it, but some older ones are "classic" Bluetooth only, and a browser cannot
 * reach those at all. The button is shown only where the browser has Web
 * Bluetooth (Chrome on Android and computers; not iPhone), and a printer that
 * offers no way to write to it is reported as such rather than failing quietly.
 */

import { drawBill, type Bill, type BillLabels } from './bill-pdf';

/** A 58 mm roll: 384 dots across at 203 dpi. */
const DOTS = 384;
/** The bill is laid out this wide, then shrunk to the roll, so letters stay large. */
const LAYOUT_WIDTH = 480;
/** Rows sent per picture command: small enough for any printer's buffer. */
const BAND = 64;

/**
 * The services the common printer chips put their "write here" channel
 * behind. A browser shows a device's services only if they were named before
 * pairing, so these are asked for up front.
 */
const SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

/* Just enough of the Web Bluetooth types for this file. */
type Characteristic = {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValueWithResponse?: (data: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
  writeValue: (data: BufferSource) => Promise<void>;
};
type Service = { getCharacteristics: () => Promise<Characteristic[]> };
type Server = { connected: boolean; getPrimaryServices: () => Promise<Service[]> };
type Device = { name?: string; gatt?: { connected: boolean; connect: () => Promise<Server> } };
type BluetoothApi = {
  requestDevice: (options: object) => Promise<Device>;
  getDevices?: () => Promise<Device[]>;
};

export class PrinterError extends Error {
  constructor(public readonly kind: 'cancelled' | 'unsupported' | 'failed') {
    super(kind);
  }
}

function bluetooth(): BluetoothApi | null {
  if (typeof navigator === 'undefined') return null;
  return (navigator as unknown as { bluetooth?: BluetoothApi }).bluetooth ?? null;
}

/** Whether this browser can reach a Bluetooth printer at all. */
export function canPrintBluetooth(): boolean {
  return bluetooth() !== null;
}

/** The printer chosen this session, so the second bill needs no picking. */
let chosen: { device: Device; channel: Characteristic } | null = null;

async function channelOf(device: Device): Promise<Characteristic> {
  if (!device.gatt) throw new PrinterError('unsupported');
  const server = await device.gatt.connect();
  for (const service of await server.getPrimaryServices()) {
    for (const characteristic of await service.getCharacteristics()) {
      if (characteristic.properties.write || characteristic.properties.writeWithoutResponse) return characteristic;
    }
  }
  throw new PrinterError('unsupported');
}

/**
 * The printer to use: the one already connected, else one paired before
 * (where the browser lets a page see those), else the browser's own chooser.
 * Must be called straight from a tap — the chooser needs one.
 */
async function connect(): Promise<Characteristic> {
  const api = bluetooth();
  if (!api) throw new PrinterError('unsupported');

  if (chosen?.device.gatt?.connected) return chosen.channel;
  if (chosen) {
    try {
      chosen = { device: chosen.device, channel: await channelOf(chosen.device) };
      return chosen.channel;
    } catch {
      chosen = null;
    }
  }

  let device: Device;
  try {
    device = await api.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
  } catch (error) {
    // Closing the chooser is the owner changing their mind.
    if ((error as { name?: string })?.name === 'NotFoundError') throw new PrinterError('cancelled');
    throw new PrinterError('failed');
  }
  const channel = await channelOf(device);
  chosen = { device, channel };
  return channel;
}

/**
 * The picture as ESC/POS bytes: reset, the bill in bands, a few blank lines so
 * the tear bar clears the last line.
 */
export function rasterCommands(dots: Uint8ClampedArray, width: number, height: number): Uint8Array[] {
  const bytesPerRow = width / 8;
  const parts: Uint8Array[] = [Uint8Array.of(0x1b, 0x40)];
  for (let top = 0; top < height; top += BAND) {
    const rows = Math.min(BAND, height - top);
    const band = new Uint8Array(8 + bytesPerRow * rows);
    band.set([0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, rows & 0xff, rows >> 8]);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const at = ((top + y) * width + x) * 4;
        // Dark enough is a dot. Grey text prints, faint rules do not.
        const light = 0.299 * dots[at] + 0.587 * dots[at + 1] + 0.114 * dots[at + 2];
        if (light < 170) band[8 + y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    parts.push(band);
  }
  parts.push(Uint8Array.of(0x1b, 0x64, 0x04));
  return parts;
}

async function send(channel: Characteristic, bytes: Uint8Array) {
  // Small pieces: a Bluetooth packet is small, and cheap printers drop what
  // overflows their buffer rather than wait for it.
  const piece = 180;
  for (let at = 0; at < bytes.length; at += piece) {
    const chunk = bytes.slice(at, at + piece);
    if (channel.properties.write && channel.writeValueWithResponse) {
      await channel.writeValueWithResponse(chunk);
    } else if (channel.writeValueWithoutResponse) {
      await channel.writeValueWithoutResponse(chunk);
      await new Promise((resolve) => setTimeout(resolve, 15));
    } else {
      await channel.writeValue(chunk);
    }
  }
}

/** Print this bill. Call it from a tap. */
export async function printBill(bill: Bill, labels: BillLabels): Promise<void> {
  // Connect first, while the tap still counts as the owner asking.
  const channel = await connect();

  const drawn = drawBill(bill, labels, LAYOUT_WIDTH);
  const height = Math.round((drawn.height * DOTS) / LAYOUT_WIDTH);
  const roll = document.createElement('canvas');
  roll.width = DOTS;
  roll.height = height;
  const ctx = roll.getContext('2d');
  if (!ctx) throw new PrinterError('failed');
  ctx.drawImage(drawn, 0, 0, DOTS, height);
  const { data } = ctx.getImageData(0, 0, DOTS, height);

  try {
    for (const part of rasterCommands(data, DOTS, height)) await send(channel, part);
  } catch {
    chosen = null;
    throw new PrinterError('failed');
  }
}
