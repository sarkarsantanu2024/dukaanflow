'use client';

/**
 * The shop's photo and the owner's own, changed from the owner's Menu.
 *
 * Saved the moment a picture is picked: there is no form here to forget to
 * save. The shop photo is the top of the card that travels with every shop
 * and bill link on WhatsApp; the owner's photo is on the card and the shop page.
 *
 * Phone and address are not here on purpose (see the photos route), and the
 * row says so, with the number to call.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePicker } from '@/components/admin/ImagePicker';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';
import { ownerDict } from '@/lib/owner-i18n';
import { supportDetails } from '@/lib/support';
import type { Locale } from '@/lib/i18n';

type Photos = { imageData: string; ownerImageData: string };

export function OwnerPhotos({ slug, locale }: { slug: string; locale: Locale }) {
  const t = ownerDict(locale);
  const router = useRouter();
  const { push } = useToast();
  const support = supportDetails();
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState<Photos | null>(null);
  const [saving, setSaving] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !photos) {
      try {
        const response = await fetch(`/api/owner/${slug}/photos`);
        if (response.ok) setPhotos((await response.json()) as Photos);
        else push(t.networkError, 'error');
      } catch {
        push(t.networkError, 'error');
      }
    }
  }

  async function save(field: keyof Photos, value: string) {
    const before = photos;
    setPhotos((current) => (current ? { ...current, [field]: value } : current));
    setSaving(true);
    try {
      const response = await fetch(`/api/owner/${slug}/photos`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setPhotos(before);
        push(payload.error ?? t.networkError, 'error');
        return;
      }
      push(t.photoSaved, 'success');
      router.refresh();
    } catch {
      setPhotos(before);
      push(t.networkError, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl bg-card ring-1 ring-slate-200">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-brand-50"
      >
        <span aria-hidden className="text-xl">📷</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-slate-700">{t.photosTitle}</span>
          <span className="block text-xs text-slate-500">{t.photosHint}</span>
        </span>
        <span aria-hidden className="text-slate-400">{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-slate-100 px-4 py-4">
          {!photos ? (
            <Spinner className="h-5 w-5" />
          ) : (
            <>
              <ImagePicker
                label={t.photoShop}
                value={photos.imageData}
                shape="wide"
                busy={saving}
                onChange={(value) => void save('imageData', value)}
                onError={(message) => push(message, 'error')}
              />
              <ImagePicker
                label={t.photoOwner}
                value={photos.ownerImageData}
                shape="circle"
                busy={saving}
                onChange={(value) => void save('ownerImageData', value)}
                onError={(message) => push(message, 'error')}
              />
            </>
          )}
          <p className="rounded-lg bg-sunk px-3 py-2 text-sm text-slate-600">
            {t.photosAskAdmin}
            {support.phone && (
              <>
                {' '}
                <a href={`tel:+91${support.phone}`} className="font-semibold text-brand-700 underline">
                  +91 {support.phone}
                </a>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
