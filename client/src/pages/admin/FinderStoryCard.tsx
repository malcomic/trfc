import { ChangeEvent, useState } from 'react'
import { AlertCircle, ImageIcon } from 'lucide-react'
import AdminConfirmDialog from '../../components/AdminConfirmDialog'
import { uploadPageMedia } from '../../api/pageVideos'
import {
  deleteSiteImage,
  saveSiteImage,
  type SiteImage,
  type SiteImages,
  type SiteImageSlot,
} from '../../api/siteImages'
import { inputClass, MAX_ALT_LENGTH, MAX_UPLOAD_BYTES, primaryButton, secondaryButton } from './siteImageStyles'

export interface StoryPhotoSpec {
  slot: SiteImageSlot
  label: string
  badgeHint: string
  /** Plan slideshow only: each slide has its own caption. */
  captionHint?: string
}

interface Fields {
  url: string
  alt: string
  badge: string
  caption: string
  quote: string
}

const toFields = (img?: SiteImage): Fields => ({
  url: img?.image_url ?? '',
  alt: img?.alt_text ?? '',
  badge: img?.badge ?? '',
  caption: img?.caption ?? '',
  quote: img?.quote ?? '',
})

const EMPTY: Fields = { url: '', alt: '', badge: '', caption: '', quote: '' }

const sameFields = (a: Fields, b: Fields) =>
  a.url === b.url &&
  a.alt.trim() === b.alt &&
  a.badge.trim() === b.badge &&
  a.caption.trim() === b.caption &&
  a.quote.trim() === b.quote

/**
 * Multi-photo editor for the finder "real results" screens and the plan slideshow.
 * - `story`: two photos plus one shared caption and quote (stored on the last photo).
 * - `results`: three photos, each with its own badge and caption.
 * The finder only uses a set once every photo is saved, so Save needs all of them.
 */
export default function FinderStoryCard({
  kind,
  title,
  description,
  photos,
  images,
  captionHint,
  quoteHint,
  onChanged,
}: {
  kind: 'story' | 'results'
  title: string
  description: string
  photos: StoryPhotoSpec[]
  images: SiteImages
  captionHint?: string
  quoteHint?: string
  onChanged: () => void
}) {
  const initialFields = photos.map((p) => toFields(images[p.slot]))
  const [fields, setFields] = useState<Fields[]>(initialFields)
  const [progress, setProgress] = useState<number | null>(null)
  const [uploading, setUploading] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)

  const lastIndex = photos.length - 1
  const hasSaved = photos.some((p) => images[p.slot])
  const complete = fields.every((f) => f.url)
  const unchanged = fields.every((f, i) => sameFields(f, initialFields[i]!))

  const update = (index: number, patch: Partial<Fields>) =>
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)))

  const chooseImage = async (index: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setNotice('')
    if (!file.type.startsWith('image/')) return setError('Choose an image file (JPG, PNG or WebP).')
    if (file.size > MAX_UPLOAD_BYTES) return setError('That image is over 10 MB. Resize it and try again.')
    try {
      setUploading(index)
      setProgress(0)
      update(index, { url: await uploadPageMedia(file, 'image', setProgress, 'trfc_site') })
    } catch (err: any) {
      setError(err.response?.data?.error || 'Upload failed. Please try again.')
    } finally {
      setProgress(null)
      setUploading(null)
    }
  }

  const save = async () => {
    setError('')
    setNotice('')
    setSaving(true)
    try {
      for (let i = 0; i < photos.length; i++) {
        const f = fields[i]!
        const isLast = i === lastIndex
        await saveSiteImage(photos[i]!.slot, {
          image_url: f.url,
          alt_text: f.alt.trim() || null,
          badge: f.badge.trim() || null,
          caption: kind === 'results' || isLast ? f.caption.trim() || null : null,
          quote: kind === 'story' && isLast ? f.quote.trim() || null : null,
        })
      }
      setNotice('Saved. The onboarding now shows this set.')
      onChanged()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save. Some photos may have been saved; try again.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setConfirmRemove(false)
    setError('')
    try {
      await Promise.all(photos.map((p) => deleteSiteImage(p.slot)))
      setFields(photos.map(() => EMPTY))
      setNotice('Removed. The onboarding shows the built-in photos again.')
      onChanged()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to remove the photos')
    }
  }

  const busy = saving || progress != null

  return (
    <section className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-5 text-gray-900 dark:text-gray-100 space-y-4">
      <div>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400">{description}</p>
      </div>

      <div className={`grid grid-cols-1 gap-4 ${photos.length > 2 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        {photos.map((photo, i) => {
          const f = fields[i]!
          return (
            <div key={photo.slot} className="space-y-3">
              <div className="text-sm font-semibold">{photo.label}</div>
              <div className="w-full min-h-[160px] rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 flex items-center justify-center">
                {f.url ? (
                  <img
                    src={f.url}
                    alt={f.alt || photo.label}
                    className="block w-auto max-w-full max-h-[320px] object-contain"
                  />
                ) : (
                  <span className="text-sm text-gray-500 dark:text-gray-400 px-3 text-center">No photo yet</span>
                )}
              </div>

              <div className="space-y-1">
                <label className={`${secondaryButton} inline-flex items-center gap-2 cursor-pointer`}>
                  <ImageIcon size={16} /> {f.url ? 'Replace photo' : 'Upload photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => chooseImage(i, e)}
                    disabled={busy}
                  />
                </label>
                {uploading === i && progress != null && (
                  <div className="w-full max-w-sm">
                    <div className="h-2 rounded bg-gray-200 dark:bg-gray-700 overflow-hidden">
                      <div
                        className="h-full bg-primary dark:bg-primary-dark transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Uploading… {progress}%</p>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor={`badge-${photo.slot}`} className="block text-sm font-semibold">
                  Label on the photo
                </label>
                <input
                  id={`badge-${photo.slot}`}
                  type="text"
                  maxLength={60}
                  placeholder={photo.badgeHint}
                  value={f.badge}
                  onChange={(e) => update(i, { badge: e.target.value })}
                  className={inputClass}
                />
              </div>

              {kind === 'results' && (
                <div className="space-y-1">
                  <label htmlFor={`caption-${photo.slot}`} className="block text-sm font-semibold">
                    Caption under the photo
                  </label>
                  <input
                    id={`caption-${photo.slot}`}
                    type="text"
                    maxLength={160}
                    placeholder={photo.captionHint}
                    value={f.caption}
                    onChange={(e) => update(i, { caption: e.target.value })}
                    className={inputClass}
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor={`alt-${photo.slot}`} className="block text-sm font-semibold">
                  Alt text
                </label>
                <input
                  id={`alt-${photo.slot}`}
                  type="text"
                  maxLength={MAX_ALT_LENGTH}
                  placeholder="Short description for screen readers"
                  value={f.alt}
                  onChange={(e) => update(i, { alt: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>
          )
        })}
      </div>

      {kind === 'story' && (
        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor={`caption-${photos[lastIndex]!.slot}`} className="block text-sm font-semibold">
              Name and result line
            </label>
            <input
              id={`caption-${photos[lastIndex]!.slot}`}
              type="text"
              maxLength={160}
              placeholder={captionHint}
              value={fields[lastIndex]!.caption}
              onChange={(e) => update(lastIndex, { caption: e.target.value })}
              className={inputClass}
            />
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Shown under both photos. Leave empty to use the built-in line.
            </p>
          </div>
          <div className="space-y-1">
            <label htmlFor={`quote-${photos[lastIndex]!.slot}`} className="block text-sm font-semibold">
              Quote
            </label>
            <textarea
              id={`quote-${photos[lastIndex]!.slot}`}
              rows={3}
              maxLength={400}
              placeholder={quoteHint}
              value={fields[lastIndex]!.quote}
              onChange={(e) => update(lastIndex, { quote: e.target.value })}
              className={inputClass}
            />
            <p className="text-xs text-gray-500 dark:text-gray-400">Leave empty to use the built-in quote.</p>
          </div>
        </div>
      )}

      {!complete && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Upload every photo to save this set. Until then the onboarding shows the built-in photos.
        </p>
      )}
      {error && (
        <div className="flex gap-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 text-sm text-red-700 dark:text-red-400">
          <AlertCircle size={16} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}
      {notice && <p className="text-sm text-green-600 dark:text-green-400">{notice}</p>}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={save} disabled={!complete || unchanged || busy} className={primaryButton}>
          {saving ? 'Saving…' : 'Save set'}
        </button>
        {hasSaved && (
          <button type="button" onClick={() => setConfirmRemove(true)} disabled={busy} className={secondaryButton}>
            Remove
          </button>
        )}
      </div>

      <AdminConfirmDialog
        open={confirmRemove}
        title={`Remove ${title.toLowerCase()}?`}
        message="The onboarding will show the built-in photos for this set until a new one is saved."
        confirmLabel="Remove"
        variant="danger"
        onConfirm={remove}
        onCancel={() => setConfirmRemove(false)}
      />
    </section>
  )
}
