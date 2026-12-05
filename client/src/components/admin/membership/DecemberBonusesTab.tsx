import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, FileText, Loader, Pencil, Trash2, Upload, X } from 'lucide-react'
import { adminSelectClass } from '../reachOut/ReachOutFilters'
import {
  deleteDecemberBonus,
  getAdminDecemberBonuses,
  upsertDecemberBonus,
  type AdminDecemberBonusSlot,
} from '../../../api/admin/membership'
import { fileSize } from '../../../content/membership'

const MAX_BYTES = 25 * 1024 * 1024
const errorOf = (err: any, fallback: string) => err?.response?.data?.error || fallback

function BonusSlotRow({
  slot,
  onSaved,
  onDeleted,
}: {
  slot: AdminDecemberBonusSlot
  onSaved: (slot: AdminDecemberBonusSlot) => void
  onDeleted: (bonusNumber: number) => void
}) {
  const [editing, setEditing] = useState(!slot.uploaded)
  const [title, setTitle] = useState(slot.title)
  const [description, setDescription] = useState(slot.description)
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setTitle(slot.title)
    setDescription(slot.description)
    if (!slot.uploaded) setEditing(true)
  }, [slot])

  const pick = (next: File | null) => {
    setError('')
    if (next && next.size > MAX_BYTES) {
      setError('The PDF must be 25 MB or smaller')
      return setFile(null)
    }
    setFile(next)
  }

  const run = async (action: () => Promise<void>, fallback: string) => {
    try {
      setBusy(true)
      setError('')
      await action()
    } catch (err) {
      setError(errorOf(err, fallback))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const save = () => {
    if (!slot.uploaded && !file) return setError('Choose a PDF to upload')
    if (file && file.size > MAX_BYTES) return setError('The PDF must be 25 MB or smaller')
    return run(async () => {
      const saved = await upsertDecemberBonus(
        slot.bonusNumber,
        { title, description, isPublished: slot.isPublished },
        file,
        setProgress
      )
      onSaved(saved)
      setFile(null)
      if (fileInput.current) fileInput.current.value = ''
      setEditing(false)
    }, 'Could not save this bonus guide')
  }

  const togglePublished = () => {
    if (!slot.uploaded) return setError('Upload a PDF before publishing')
    return run(async () => {
      onSaved(await upsertDecemberBonus(slot.bonusNumber, { isPublished: !slot.isPublished }))
    }, 'Could not update publish status')
  }

  const remove = () => {
    if (!slot.uploaded) return
    if (!window.confirm(`Remove the PDF for bonus ${slot.bonusNumber}? Members with this grant will lose the download until you upload again.`)) {
      return
    }
    void run(async () => {
      await deleteDecemberBonus(slot.bonusNumber)
      onDeleted(slot.bonusNumber)
      setEditing(true)
      setFile(null)
    }, 'Could not delete this bonus guide')
  }

  const iconButton =
    'p-2 min-h-[44px] min-w-[44px] rounded-lg border border-gray-300 dark:border-gray-600 disabled:opacity-30'

  return (
    <li className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 text-gray-900 dark:text-gray-100 text-sm">
      <div className="flex flex-wrap items-start gap-3">
        <FileText className="w-5 h-5 mt-1 text-gray-500 flex-shrink-0" />
        <div className="flex-1 min-w-[12rem]">
          <p className="font-semibold m-0">
            Bonus {slot.bonusNumber}: {slot.title}
          </p>
          {slot.uploaded ? (
            <p className="text-xs text-gray-500 dark:text-gray-400 m-0">
              {slot.fileName} · {fileSize(slot.bytes)}
            </p>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-400 m-0">No PDF uploaded yet</p>
          )}
          {slot.description && <p className="text-gray-600 dark:text-gray-300 mt-1 mb-0">{slot.description}</p>}
        </div>
        <label className="flex items-center gap-2 min-h-[44px] cursor-pointer">
          <input
            type="checkbox"
            checked={slot.isPublished}
            onChange={togglePublished}
            disabled={busy || !slot.uploaded}
            className="w-5 h-5"
          />
          <span className="font-semibold">{slot.isPublished ? 'Published' : 'Draft'}</span>
        </label>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-label={editing ? 'Stop editing' : 'Edit'}
            className={iconButton}
          >
            {editing ? <X size={16} /> : <Pencil size={16} />}
          </button>
          {slot.uploaded && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              aria-label="Delete"
              className={`${iconButton} text-red-600 dark:text-red-400`}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
          <label className="block md:col-span-2">
            <span className="block mb-1">{slot.uploaded ? 'Replace the PDF (optional)' : 'PDF file (up to 25 MB)'}</span>
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
              className="block w-full text-sm min-h-[44px]"
            />
          </label>
          <label className="block md:col-span-2">
            <span className="block mb-1">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={adminSelectClass} />
          </label>
          <label className="block md:col-span-2">
            <span className="block mb-1">Description (optional)</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={1000}
              className={adminSelectClass}
            />
          </label>
          <div className="md:col-span-2 flex items-center justify-end gap-3">
            {progress !== null && <span className="text-xs text-gray-500">Uploading {progress}%</span>}
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg bg-primary dark:bg-primary-dark text-white dark:text-black font-semibold disabled:opacity-50"
            >
              {busy ? (
                'Saving…'
              ) : (
                <>
                  {slot.uploaded ? <Check size={16} /> : <Upload size={16} />}
                  {slot.uploaded ? 'Save' : 'Upload'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-red-600 dark:text-red-400 mt-2 mb-0">{error}</p>}
    </li>
  )
}

export default function DecemberBonusesTab() {
  const [slots, setSlots] = useState<AdminDecemberBonusSlot[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getAdminDecemberBonuses()
      .then(setSlots)
      .catch(() => setError('Failed to load December bonuses'))
  }, [])

  if (!slots) {
    return error ? (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 flex gap-3 text-red-700 dark:text-red-400">
        <AlertCircle className="w-5 h-5 flex-shrink-0" /> {error}
      </div>
    ) : (
      <div className="flex items-center justify-center h-48">
        <Loader className="w-8 h-8 text-gray-400 animate-spin" />
      </div>
    )
  }

  const emptySlot = (bonusNumber: number, previous: AdminDecemberBonusSlot): AdminDecemberBonusSlot => ({
    bonusNumber,
    title: previous.title,
    description: '',
    fileName: null,
    bytes: 0,
    isPublished: false,
    uploaded: false,
    createdAt: null,
    updatedAt: null,
  })

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-400 m-0">
        Upload one PDF per December bonus (1–6). Published guides are downloadable immediately for members who
        locked that bonus when they joined. These do not appear in the Guides library.
      </p>
      {error && <p className="text-sm text-red-600 dark:text-red-400 m-0">{error}</p>}
      <ul className="space-y-3 list-none p-0 m-0">
        {slots.map((slot) => (
          <BonusSlotRow
            key={slot.bonusNumber}
            slot={slot}
            onSaved={(saved) =>
              setSlots((list) => list?.map((s) => (s.bonusNumber === saved.bonusNumber ? saved : s)) ?? list)
            }
            onDeleted={(bonusNumber) =>
              setSlots(
                (list) =>
                  list?.map((s) => (s.bonusNumber === bonusNumber ? emptySlot(bonusNumber, s) : s)) ?? list
              )
            }
          />
        ))}
      </ul>
    </div>
  )
}
