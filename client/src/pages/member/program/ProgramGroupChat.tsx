import { FormEvent, useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  appendUniqueMessage,
  applyReactionUpdate,
  getProgramGroup,
  getProgramGroupMessages,
  groupTitle,
  markMessageRemoved,
  postProgramGroupMessage,
  toggleProgramGroupReaction,
  type GroupMessageItem,
  type GroupReaction,
  type MemberProgramGroupResponse,
} from '../../../api/groups'
import GroupMessageList, { PinnedBanner } from '../../../components/groups/GroupMessageList'
import { dashCard, dashHeading, dashLink, dashMuted } from '../../../components/member/dashboard/ui'
import MemberPageHeader from '../../../components/member/MemberPageHeader'
import { BackLink, LoadError, NotEnrolledCard, PageSpinner } from '../../../components/member/program/ProgramBits'
import { PROGRAM_COPY, splitHeading } from '../../../content/programPages'
import { dashboardProgramPath, programPath } from '../../../content/programs'
import { useGroupSocket, type GroupWsIncoming } from '../../../hooks/useGroupSocket'
import { useMemberProgram } from '../../../hooks/useMemberProgram'
import { ctaButton } from '../../../utils/themeClasses'

export default function ProgramGroupChat() {
  const { slug } = useParams()
  const program = useMemberProgram(slug)
  const programSlug = program?.slug ?? ''

  const [info, setInfo] = useState<MemberProgramGroupResponse | null>(null)
  const [messages, setMessages] = useState<GroupMessageItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<{ message: string; notEnrolled: boolean } | null>(null)

  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState('')

  const load = useCallback(async () => {
    if (!programSlug) return
    try {
      const g = await getProgramGroup(programSlug)
      setInfo(g)
      if (g.group) {
        setMessages(await getProgramGroupMessages(programSlug))
      }
      setLoadError(null)
    } catch (err: any) {
      setLoadError({
        message: err.response?.data?.error || 'Could not load the group chat.',
        notEnrolled: err.response?.status === 403,
      })
    } finally {
      setLoading(false)
    }
  }, [programSlug])

  useEffect(() => {
    void load()
  }, [load])

  const handleWsEvent = useCallback((evt: GroupWsIncoming) => {
    if (evt.type === 'message:new') {
      setMessages((prev) => appendUniqueMessage(prev, evt.message))
    } else if (evt.type === 'message:removed') {
      setMessages((prev) => markMessageRemoved(prev, evt.messageId))
      setInfo((prev) =>
        prev && prev.group && prev.group.pinnedMessageId === evt.messageId
          ? { ...prev, group: { ...prev.group, pinnedMessageId: null }, pinnedMessage: null }
          : prev
      )
    } else if (evt.type === 'message:pinned') {
      setInfo((prev) =>
        prev && prev.group
          ? {
              ...prev,
              group: { ...prev.group, pinnedMessageId: evt.pinnedMessage?.id ?? null },
              pinnedMessage: evt.pinnedMessage,
            }
          : prev
      )
    } else if (evt.type === 'reaction:updated') {
      setMessages((prev) => applyReactionUpdate(prev, evt.messageId, evt.reactions, true))
    } else if (evt.type === 'group:settings') {
      setInfo((prev) => {
        if (!prev || !prev.group) return prev
        const coachesOnly = evt.postingMode === 'coaches_only'
        return {
          ...prev,
          group: { ...prev.group, postingMode: evt.postingMode, autoPostSettings: evt.autoPostSettings },
          canPost: coachesOnly ? false : prev.canPost,
          readOnlyReason: coachesOnly ? 'Only coaches can post in this group right now.' : prev.readOnlyReason,
        }
      })
    }
  }, [])

  useGroupSocket(info?.group?.id ?? null, handleWsEvent, () => void load())

  if (!program) return <Navigate to="/dashboard/programs" replace />
  const heading = splitHeading(program.name)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim() || busy) return
    try {
      setBusy(true)
      setSendError('')
      const msg = await postProgramGroupMessage(program.slug, draft)
      setMessages((prev) => appendUniqueMessage(prev, msg))
      setDraft('')
    } catch (err: any) {
      setSendError(err.response?.data?.error || 'Could not send message')
    } finally {
      setBusy(false)
    }
  }

  const handleReact = async (messageId: string, emoji: GroupReaction) => {
    try {
      const res = await toggleProgramGroupReaction(program.slug, messageId, emoji)
      setMessages((prev) => applyReactionUpdate(prev, res.messageId, res.reactions, false))
    } catch {
      // Ignore transient errors.
    }
  }

  const body = () => {
    if (loading) return <PageSpinner />
    if (loadError?.notEnrolled) return <NotEnrolledCard programPagePath={programPath(program.slug)} />
    if (loadError || !info) return <LoadError message={loadError?.message ?? PROGRAM_COPY.loadFailed} onRetry={load} />

    if (info.needsGender || !info.group) {
      return (
        <section className={`${dashCard} max-w-xl`}>
          <h2 className={dashHeading}>Set your gender to join your group</h2>
          <p className={`${dashMuted} mt-2`}>
            Each program has a women&apos;s group and a men&apos;s group. Pick yours in Settings to open the chat.
          </p>
          <Link to="/dashboard/profile" className={`${dashLink} inline-block mt-4`}>
            Open settings
          </Link>
        </section>
      )
    }

    return (
      <section className={`${dashCard} max-w-3xl space-y-4`}>
        <h2 className={dashHeading}>{groupTitle(info.group.programName, info.group.gender)}</h2>

        <PinnedBanner message={info.pinnedMessage} />

        <div className="max-h-[480px] overflow-y-auto pr-1">
          <GroupMessageList
            messages={messages}
            pinnedMessageId={info.group.pinnedMessageId}
            programSlug={program.slug}
            onReact={handleReact}
          />
        </div>

        {info.canPost ? (
          <form onSubmit={submit} className="space-y-3 pt-3 border-t border-mist/40 light:border-mist-light/40">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              placeholder="Write to the group…"
              className="w-full px-3 py-2 bg-ash light:bg-smoke-light border border-mist/40 light:border-mist-light/40 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
            />
            {sendError && <p className="m-0 text-red-500 text-sm font-barlow">{sendError}</p>}
            <button type="submit" disabled={busy} className={`${ctaButton} disabled:opacity-50`}>
              {busy ? 'Sending…' : 'Send message'}
            </button>
          </form>
        ) : (
          <p className={`${dashMuted} pt-3 border-t border-mist/40 light:border-mist-light/40`}>
            {info.readOnlyReason || 'You can read this group, but posting is currently off.'}
          </p>
        )}
      </section>
    )
  }

  return (
    <>
      <BackLink to={dashboardProgramPath(program.slug)}>Back to program</BackLink>
      <MemberPageHeader title={heading.title} highlight={heading.highlight} subtitle="Group chat" />
      {body()}
    </>
  )
}
