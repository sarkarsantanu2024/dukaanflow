'use client';

/**
 * TABLE QR CODES — one sticker per restaurant table.
 *
 * Each code opens the shop at `?table=N`, so the order arrives as "Table 4" with
 * no address and no area. The owner picks how many tables they have and gets
 * an A4 PDF, four cards a page, to print here or at any print shop.
 *
 * The cards are drawn on a canvas rather than written with jsPDF's text,
 * because jsPDF has no Bengali or Hindi letters and a shop name or the words
 * under the code may be in either. Same reason as `lib/bill-pdf.ts`.
 */

import { useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Button } from '@/components/ui/Button';
import { PdfIcon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { MAX_TABLES, tableUrl } from '@/lib/tables';
import { baseUrl } from '@/lib/qr';
import type { Locale } from '@/lib/i18n';

const TEXT: Record<
  Locale,
  {
    title: string;
    lead: string;
    howMany: string;
    download: string;
    making: string;
    failed: string;
    table: string;
    scan: string;
    steps: string[];
  }
> = {
  en: {
    title: 'Table QR codes',
    lead: 'Put one on each table. Customers scan it, order from their seat, and the order comes to you as "Table 4".',
    howMany: 'How many tables?',
    download: 'Download PDF to print',
    making: 'Making the PDF…',
    failed: 'Could not make the PDF. Please try again.',
    table: 'Table',
    scan: 'Scan to order from your table',
    steps: [
      'Download the PDF and print it (any print shop can do it).',
      'Cut out the cards and stick each one on its own table.',
      'Orders from a table show the table number on your Orders screen.',
    ],
  },
  bn: {
    title: 'টেবিলের QR কোড',
    lead: 'প্রতিটা টেবিলে একটা করে লাগান। খদ্দের স্ক্যান করে বসে বসেই অর্ডার দেবেন, অর্ডার আসবে "টেবিল 4" লেখা হয়ে।',
    howMany: 'কটা টেবিল?',
    download: 'প্রিন্টের জন্য PDF নামান',
    making: 'PDF তৈরি হচ্ছে…',
    failed: 'PDF তৈরি করা গেল না। আবার চেষ্টা করুন।',
    table: 'টেবিল',
    scan: 'টেবিল থেকে অর্ডার করতে স্ক্যান করুন',
    steps: [
      'PDF নামিয়ে প্রিন্ট করুন (যে কোনও প্রিন্টের দোকানে হবে)।',
      'কার্ডগুলো কেটে প্রতিটা টেবিলে একটা করে লাগান।',
      'টেবিলের অর্ডারে অর্ডার পাতায় টেবিল নম্বর দেখা যাবে।',
    ],
  },
  hi: {
    title: 'टेबल के QR कोड',
    lead: 'हर टेबल पर एक लगाइए। ग्राहक स्कैन करके बैठे-बैठे ऑर्डर देंगे, और ऑर्डर "टेबल 4" लिखकर आएगा।',
    howMany: 'कितनी टेबल?',
    download: 'प्रिंट के लिए PDF डाउनलोड करें',
    making: 'PDF बन रहा है…',
    failed: 'PDF नहीं बन सका। फिर से कोशिश करें।',
    table: 'टेबल',
    scan: 'टेबल से ऑर्डर करने के लिए स्कैन करें',
    steps: [
      'PDF डाउनलोड करके प्रिंट कीजिए (किसी भी प्रिंट की दुकान पर)।',
      'कार्ड काटकर हर टेबल पर एक लगाइए।',
      'टेबल के ऑर्डर में ऑर्डर स्क्रीन पर टेबल नंबर दिखेगा।',
    ],
  },
};

/** One card, in canvas pixels. 5:7, four to an A4 page. */
const CARD_W = 600;
const CARD_H = 840;
const QR_PX = 420;

export function TableQrScreen({
  slug,
  shopName,
  locale,
}: {
  slug: string;
  shopName: string;
  locale: Locale;
}) {
  const w = TEXT[locale] ?? TEXT.en;
  const { push } = useToast();
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const qrHolder = useRef<HTMLDivElement>(null);

  const tables = useMemo(
    () => Array.from({ length: Math.min(MAX_TABLES, Math.max(1, count)) }, (_, i) => String(i + 1)),
    [count],
  );
  const origin = baseUrl();

  function drawCard(tableNo: string, qr: HTMLCanvasElement): string {
    const canvas = document.createElement('canvas');
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    // A dashed edge to cut along.
    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, CARD_W - 12, CARD_H - 12);
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 40px system-ui, "Noto Sans Bengali", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(shopName.slice(0, 26), CARD_W / 2, 90, CARD_W - 60);

    ctx.fillStyle = '#047857';
    ctx.font = 'bold 96px system-ui, "Noto Sans Bengali", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(`${w.table} ${tableNo}`, CARD_W / 2, 200, CARD_W - 60);

    ctx.drawImage(qr, (CARD_W - QR_PX) / 2, 240, QR_PX, QR_PX);

    ctx.fillStyle = '#334155';
    ctx.font = '500 30px system-ui, "Noto Sans Bengali", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(w.scan, CARD_W / 2, 730, CARD_W - 60);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Halkhata', CARD_W / 2, 790);
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  async function download() {
    setBusy(true);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      // Four to a page: two across, two down, with a margin to cut.
      const cardW = 90;
      const cardH = 126;
      const left = (210 - cardW * 2) / 3;
      const top = (297 - cardH * 2) / 2 - 2;
      const canvases = qrHolder.current?.querySelectorAll('canvas') ?? [];
      tables.forEach((tableNo, index) => {
        const onPage = index % 4;
        if (index > 0 && onPage === 0) doc.addPage();
        const col = onPage % 2;
        const row = Math.floor(onPage / 2);
        const image = drawCard(tableNo, canvases[index] as HTMLCanvasElement);
        doc.addImage(image, 'JPEG', left + col * (cardW + left), top + row * (cardH + 4), cardW, cardH);
      });
      doc.save(`halkhata-${slug}-table-qr.pdf`);
    } catch {
      push(w.failed, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-card p-5 shadow-card">
        <h1 className="text-lg font-semibold text-slate-900">{w.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{w.lead}</p>

        <label className="mt-5 block text-sm font-semibold text-slate-800" htmlFor="table-count">
          {w.howMany}
        </label>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCount((n) => Math.max(1, n - 1))}
            className="h-12 w-12 rounded-xl bg-slate-100 text-2xl font-semibold text-slate-700"
            aria-label="−"
          >
            −
          </button>
          <input
            id="table-count"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_TABLES}
            value={count}
            onChange={(event) =>
              setCount(Math.min(MAX_TABLES, Math.max(1, Number(event.target.value) || 1)))
            }
            className="h-12 w-20 rounded-xl border border-slate-300 text-center text-xl font-semibold tabular-nums"
          />
          <button
            type="button"
            onClick={() => setCount((n) => Math.min(MAX_TABLES, n + 1))}
            className="h-12 w-12 rounded-xl bg-slate-100 text-2xl font-semibold text-slate-700"
            aria-label="+"
          >
            +
          </button>
        </div>

        <Button className="mt-5 w-full" size="lg" loading={busy} onClick={() => void download()}>
          <PdfIcon className="h-5 w-5" />
          {busy ? w.making : w.download}
        </Button>

        <ol className="mt-5 list-decimal space-y-1 pl-5 text-sm text-slate-600">
          {w.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      {/* What the cards look like: the first few, at a glance. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tables.slice(0, 6).map((tableNo) => (
          <div key={tableNo} className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-3 text-center">
            <p className="truncate text-xs font-semibold text-slate-700">{shopName}</p>
            <p className="text-xl font-bold text-brand-700">
              {w.table} {tableNo}
            </p>
            <QRCodeCanvas
              value={tableUrl(origin, slug, tableNo)}
              size={160}
              level="M"
              marginSize={1}
              style={{ width: '100%', height: 'auto' }}
            />
          </div>
        ))}
      </div>

      {/* The full-size codes the PDF is drawn from, off screen. */}
      <div ref={qrHolder} aria-hidden className="pointer-events-none fixed -left-[9999px] top-0">
        {tables.map((tableNo) => (
          <QRCodeCanvas key={tableNo} value={tableUrl(origin, slug, tableNo)} size={QR_PX} level="M" marginSize={2} />
        ))}
      </div>
    </div>
  );
}
