'use client';

/**
 * The /start page: open a shop, or come back to one.
 *
 * TWO JOBS, ONE SWITCH AT THE TOP. "New shop" is selected by default because
 * that is who arrives from an advert or the Play Store; an owner on a new phone
 * taps "I already have a shop" once. A number that already has a shop is sent
 * across to the sign-in side automatically, with the number kept, so the owner
 * who forgot they had signed up is not left at an error.
 *
 * ONLY THREE THINGS ARE REQUIRED to open a shop: a name, a mobile number and a
 * PIN. The shop's name and the owner's photo are offered and labelled
 * optional. Everything else (UPI, address, delivery) is set later from inside
 * the app, once the owner has seen what it is for.
 *
 * THE LANGUAGE BUTTONS ARE FIRST, above everything, in their own scripts: an
 * owner who cannot read the page cannot find a language setting written in it.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { Button } from '@/components/ui/Button';
import { BrandMark } from '@/components/ui/BrandMark';
import { ImagePicker } from '@/components/admin/ImagePicker';
import { PhoneIcon } from '@/components/ui/Icon';
import { toAsciiDigits } from '@/lib/digits';
import { ownerDict } from '@/lib/owner-i18n';
import { LOCALE_LABELS, LOCALES, type Locale } from '@/lib/i18n';
import { SHOP_TYPES } from '@/lib/validators';
import { SHOP_TYPE_EMOJI, SHOP_TYPE_NAMES } from '@/lib/shop-type-names';

type ShopTypeId = (typeof SHOP_TYPES)[number];

type Mode = 'signup' | 'login';

/** Digits only, the way a phone keyboard in any script types them. */
function digitsOnly(value: string, max: number): string {
  return toAsciiDigits(value).replace(/\D/g, '').slice(0, max);
}

/** The same rule the server applies, said before the round trip. */
function looksLikeMobile(value: string): boolean {
  return /^[6-9]\d{9}$/.test(value.replace(/^(91|0)(?=\d{10}$)/, ''));
}

const fieldClass =
  'mt-1 w-full rounded-xl border bg-white px-3 py-3 text-lg focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-brand-600';

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-sm font-medium text-red-600">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      )}
    </label>
  );
}

export function StartScreen({
  initialLocale,
  initialMode,
  supportPhone,
}: {
  initialLocale: Locale;
  initialMode: Mode;
  /** Ten digits, or blank when the deployment has none. */
  supportPhone: string;
}) {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [mode, setMode] = useState<Mode>(initialMode);
  const t = ownerDict(locale);

  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [shopType, setShopType] = useState<ShopTypeId | ''>('');
  const [pin, setPin] = useState('');
  const [pinAgain, setPinAgain] = useState('');
  const [shopName, setShopName] = useState('');
  const [photo, setPhoto] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    setPin('');
    setPinAgain('');
  }

  /** Server field errors arrive as short codes; this says them in the owner's language. */
  function fromServer(status: number, fields: Record<string, string> | undefined): Record<string, string> {
    if (status === 429) return { form: t.startBusy };
    const out: Record<string, string> = {};
    if (fields?.ownerName) out.ownerName = t.startNameRequired;
    if (fields?.phone) out.phone = fields.phone === 'exists' ? t.startPhoneExists : t.startPhoneInvalid;
    if (fields?.type) out.type = t.startShopTypeRequired;
    if (fields?.pin) out.pin = fields.pin === 'easy' ? t.startPinEasy : t.startPinInvalid;
    if (Object.keys(out).length === 0) out.form = status === 401 ? t.startLoginWrong : t.networkError;
    return out;
  }

  async function post(url: string, body: unknown): Promise<boolean> {
    setBusy(true);
    setErrors({});
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        slug?: string;
        /** A counter helper signed in: straight to the counter. */
        staff?: boolean;
        errors?: Record<string, string>;
      };
      if (response.ok && payload.slug) {
        router.replace(payload.staff ? `/owner/${payload.slug}/sell` : `/owner/${payload.slug}`);
        router.refresh();
        return true;
      }
      // Already has a shop: take them to sign in, number kept, and say why.
      if (response.status === 409 && payload.errors?.phone === 'exists') {
        setMode('login');
        setPin('');
        setPinAgain('');
        setErrors({ form: t.startPhoneExists });
        return false;
      }
      setErrors(fromServer(response.status, payload.errors));
      if (mode === 'login') setPin('');
      return false;
    } catch {
      setErrors({ form: t.networkError });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function signUp(event: React.FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (ownerName.trim().length < 2) found.ownerName = t.startNameRequired;
    if (!looksLikeMobile(phone)) found.phone = t.startPhoneInvalid;
    if (!shopType) found.type = t.startShopTypeRequired;
    if (pin.length !== 6) found.pin = t.startPinInvalid;
    else if (pin !== pinAgain) found.pinAgain = t.startPinMismatch;
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    await post('/api/start/signup', {
      ownerName,
      phone,
      type: shopType,
      pin,
      shopName,
      ownerImageData: photo,
      locale,
    });
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!looksLikeMobile(phone)) found.phone = t.startPhoneInvalid;
    if (pin.length !== 6) found.pin = t.startPinInvalid;
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    await post('/api/start/login', { phone, pin });
  }

  const pinInput = (value: string, onChange: (next: string) => void, invalid: boolean) => (
    <input
      inputMode="numeric"
      autoComplete="off"
      type="password"
      maxLength={6}
      value={value}
      onChange={(event) => onChange(digitsOnly(event.target.value, 6))}
      aria-invalid={invalid || undefined}
      className={clsx(fieldClass, 'text-center text-2xl tracking-[0.5em]', invalid ? 'border-red-400' : 'border-slate-300')}
    />
  );

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-6">
      <div className="mx-auto w-full max-w-md space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {LOCALES.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setLocale(option)}
              aria-pressed={option === locale}
              className={clsx(
                'h-11 rounded-xl text-base font-semibold transition',
                option === locale
                  ? 'bg-brand-600 text-white shadow-raised'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200',
              )}
            >
              {LOCALE_LABELS[option]}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-glass-edge bg-glass p-5 shadow-raised">
          <BrandMark className="text-sm" />
          <h1 className="mt-3 text-2xl font-bold leading-tight text-slate-900">{t.startTitle}</h1>
          <p className="mt-1 text-base font-medium text-brand-700">{t.startFree}</p>

          <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-sunk p-1" role="tablist">
            {(['signup', 'login'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => switchMode(key)}
                className={clsx(
                  'rounded-xl px-2 py-2.5 text-sm font-semibold leading-tight transition',
                  mode === key ? 'bg-card text-slate-900 shadow-sm' : 'text-slate-500',
                )}
              >
                {key === 'signup' ? t.startNewTab : t.startLoginTab}
              </button>
            ))}
          </div>

          {errors.form && (
            <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
              {errors.form}
            </p>
          )}

          {mode === 'signup' ? (
            <form onSubmit={signUp} className="mt-4 space-y-4" noValidate>
              <Field label={t.startOwnerName} error={errors.ownerName}>
                <input
                  value={ownerName}
                  onChange={(event) => setOwnerName(event.target.value)}
                  autoComplete="name"
                  maxLength={60}
                  className={clsx(fieldClass, errors.ownerName ? 'border-red-400' : 'border-slate-300')}
                />
              </Field>

              <Field label={t.startPhone} hint={t.startPhoneHint} error={errors.phone}>
                <input
                  value={phone}
                  onChange={(event) => setPhone(digitsOnly(event.target.value, 12))}
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="98XXXXXXXX"
                  className={clsx(fieldClass, 'tabular-nums', errors.phone ? 'border-red-400' : 'border-slate-300')}
                />
              </Field>

              {/* BUTTONS, NOT A DROP-DOWN: eight choices a shopkeeper can see
                  at once and tap, each with a picture, beats a closed box
                  they have to know to open. Nothing is pre-chosen, so nobody
                  ends up a grocery by not noticing the question. */}
              <fieldset>
                <legend className="text-sm font-semibold text-slate-700">{t.startShopType}</legend>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {SHOP_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setShopType(type);
                        setErrors(({ type: _gone, ...rest }) => rest);
                      }}
                      aria-pressed={shopType === type}
                      className={clsx(
                        'flex min-h-12 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium leading-tight transition',
                        shopType === type
                          ? 'bg-brand-50 text-brand-900 ring-2 ring-brand-600'
                          : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50',
                      )}
                    >
                      <span aria-hidden className="text-xl leading-none">{SHOP_TYPE_EMOJI[type]}</span>
                      <span className="min-w-0">{SHOP_TYPE_NAMES[locale][type]}</span>
                    </button>
                  ))}
                </div>
                {errors.type && <p className="mt-1 text-sm font-medium text-red-600">{errors.type}</p>}
              </fieldset>

              <Field label={t.startPin} hint={t.startPinHint} error={errors.pin}>
                {pinInput(pin, setPin, Boolean(errors.pin))}
              </Field>

              <Field label={t.startPinAgain} error={errors.pinAgain}>
                {pinInput(pinAgain, setPinAgain, Boolean(errors.pinAgain))}
              </Field>

              {/* The optional part, visibly separate, so nobody thinks they
                  have to fill it in before they can start. */}
              <div className="space-y-4 border-t border-slate-200 pt-4">
                <Field label={t.startShopName} hint={t.startShopNameHint}>
                  <input
                    value={shopName}
                    onChange={(event) => setShopName(event.target.value)}
                    maxLength={80}
                    className={clsx(fieldClass, 'border-slate-300')}
                  />
                </Field>

                <ImagePicker
                  label={t.startPhoto}
                  value={photo}
                  shape="square"
                  busy={busy}
                  onChange={setPhoto}
                />
              </div>

              <Button type="submit" fullWidth size="lg" loading={busy}>
                {t.startCreate}
              </Button>
            </form>
          ) : (
            <form onSubmit={signIn} className="mt-4 space-y-4" noValidate>
              <Field label={t.startPhone} error={errors.phone}>
                <input
                  value={phone}
                  onChange={(event) => setPhone(digitsOnly(event.target.value, 12))}
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="98XXXXXXXX"
                  className={clsx(fieldClass, 'tabular-nums', errors.phone ? 'border-red-400' : 'border-slate-300')}
                />
              </Field>

              <Field label={t.pinLabel} error={errors.pin}>
                {pinInput(pin, setPin, Boolean(errors.pin))}
              </Field>

              <Button type="submit" fullWidth size="lg" loading={busy}>
                {t.startLoginButton}
              </Button>

              {supportPhone && (
                <a
                  href={`tel:+91${supportPhone}`}
                  className="flex items-center justify-center gap-2 py-1 text-sm font-medium text-brand-700"
                >
                  <PhoneIcon className="h-4 w-4 shrink-0" />
                  {t.startForgotPin}
                </a>
              )}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
