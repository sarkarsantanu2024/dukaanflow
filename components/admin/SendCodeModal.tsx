'use client';

/**
 * The 4-digit code, shown once, with the WhatsApp message that sends it.
 *
 * The code cannot be read back later: the row keeps only a bcrypt hash. So this
 * dialog holds the code and the link that sends it together, with the message
 * already written in the shop's language.
 */

import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { WhatsAppIcon } from '@/components/ui/Icon';
import { LOCALES, LOCALE_LABELS, type Locale } from '@/lib/i18n';

export type IssuedCode = {
  code: string;
  shopName: string;
  shopPhone: string;
  ownerName: string;
  planName: string;
  months: number;
  renewsOn: string;
  defaultLocale: Locale;
  /** The whole message, ready to send, in each language. */
  messages: Record<Locale, string>;
};

export function SendCodeModal({
  issued,
  onClose,
}: {
  issued: IssuedCode | null;
  onClose: () => void;
}) {
  const { push } = useToast();
  // Which language to send in. Starts on the shop's own for every new code;
  // the operator may know this shopkeeper reads another.
  const [lang, setLang] = useState<Locale>('en');
  const [copied, setCopied] = useState(false);

  const code = issued?.code;
  const defaultLocale = issued?.defaultLocale;
  useEffect(() => {
    if (defaultLocale) setLang(defaultLocale);
    setCopied(false);
  }, [code, defaultLocale]);

  return (
    <Modal
      open={issued !== null}
      title="Send this code to the shop"
      tone="success"
      size="md"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
          {issued && (
            <a
              href={`https://wa.me/91${issued.shopPhone}?text=${encodeURIComponent(issued.messages[lang] ?? '')}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-white"
            >
              <WhatsAppIcon className="h-5 w-5" />
              Send on WhatsApp
            </a>
          )}
        </>
      }
    >
      {issued && (
        <>
          <p className="text-center text-5xl font-bold tracking-[0.3em] tabular-nums text-slate-900">
            {issued.code}
          </p>
          <p className="mt-2 text-center text-sm">
            <strong>{issued.shopName}</strong>
            {issued.ownerName && <> · {issued.ownerName}</>}
            <br />
            {issued.planName} · {issued.months === 12 ? '1 year' : `${issued.months} month(s)`}
            {issued.renewsOn && <> · until {issued.renewsOn}</>}
          </p>

          <div role="group" aria-label="Message language" className="mt-4 inline-flex rounded-xl bg-slate-100 p-1">
            {LOCALES.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={lang === option}
                onClick={() => {
                  setLang(option);
                  setCopied(false);
                }}
                className={
                  'rounded-lg px-3 py-1.5 text-sm font-semibold transition ' +
                  (lang === option ? 'bg-card text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')
                }
              >
                {LOCALE_LABELS[option]}
                {option === issued.defaultLocale && (
                  <span className="ml-1 text-xs font-normal text-slate-400">(shop)</span>
                )}
              </button>
            ))}
          </div>

          {/* The exact text that will be sent. Copying it is the only way to send
              it from a desktop where WhatsApp Web is not signed in. */}
          <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl bg-sunk p-3 font-sans text-sm text-slate-700">
            {issued.messages[lang]}
          </pre>

          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(issued.messages[lang] ?? '');
                setCopied(true);
              } catch {
                push('Could not copy — select the text instead', 'error');
              }
            }}
            className="mt-2 text-sm font-semibold text-brand-700 underline"
          >
            {copied ? 'Copied' : 'Copy message'}
          </button>

          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
            This is the only time you will see the code. It is stored hashed, exactly like a
            password, so nothing can read it back — send it before you close this.
          </p>
        </>
      )}
    </Modal>
  );
}
