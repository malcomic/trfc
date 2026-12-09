import { FormEvent, useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Loader } from 'lucide-react'
import { flagPain } from '../../api/coaches'
import {
  AUTO_POST_LABELS,
  appendUniqueMessage,
  applyReactionUpdate,
  deleteCoachGroupMessage,
  formatQuietDays,
  getCoachGroupDetail,
  getCoachGroupMessages,
  getCoachGroups,
  groupTitle,
  markMessageRemoved,
  pinCoachGroupMessage,
  postCoachGroupMessage,
  toggleCoachGroupReaction,
  updateCoachGroupSettings,
  type AutoPostWinType,
  type CoachGroupDetailResponse,
  type CoachGroupListItem,
  type GroupMessageItem,
  type GroupReaction,
  type PostingMode,
} from '../../api/groups'
import GroupMessageList, { PinnedBanner } from '../../components/groups/GroupMessageList'
import { useGroupSocket, type GroupWsIncoming } from '../../hooks/useGroupSocket'

const inputClass =
  'w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'

export default function CoachGroupsPage() {
  const { groupId = '' } = useParams()
  const navigate = useNavigate()

  const [groups, setGroups] = useState<CoachGroupListItem[]>([])
  const [places, setPlaces] = useState<{ used: number; limit: number }>({ used: 0, limit: 70 })
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [detail, setDetail] = useState<CoachGroupDetailResponse | null>(null)
  const [messages, setMessages] = useState<GroupMessageItem[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [chatError, setChatError] = useState('')

  const [draft, setDraft] = useState('')
  const [sendBusy, setSendBusy] = useState(false)
  const [sendError, setSendError] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [selectedWeek, setSelectedWeek] = useState<number>(1)

  const [settingsBusy, setSettingsBusy] = useState(false)
  const [flagStatus, setFlagStatus] = useState('')

  const loadList = useCallback(async () => {
    try {
      const res = await getCoachGroups()
      setGroups(res.groups)
      setPlaces(res.places)
      setListError('')
      return res.groups
    } catch (err: any) {
      setListError(err.response?.data?.error || 'Could not load your groups.')
      return []
    } finally {
      setListLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadList().then((rows) => {
      if (!groupId && rows.length > 0) {
        navigate(`/dashboard/coach/groups/${rows[0].id}`, { replace: true })
      }
    })
  }, [groupId, loadList, navigate])

  const loadSelected = useCallback(async (id: string) => {
    if (!id) return
    setChatLoading(true)
    setChatError('')
    try {
      const [d, msgs] = await Promise.all([getCoachGroupDetail(id), getCoachGroupMessages(id)])
      setDetail(d)
      setMessages(msgs)
      if (d.weeks.length > 0) setSelectedWeek(d.weeks[0].week)
      setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, unreadCount: 0 } : g)))
    } catch (err: any) {
      setChatError(err.response?.data?.error || 'Could not load this group.')
    } finally {
      setChatLoading(false)
    }
  }, [])

  useEffect(() => {
    if (groupId) void loadSelected(groupId)
  }, [groupId, loadSelected])

  const handleWsEvent = useCallback((evt: GroupWsIncoming) => {
    if (evt.type === 'message:new') {
      setMessages((prev) => appendUniqueMessage(prev, evt.message))
    } else if (evt.type === 'message:removed') {
      setMessages((prev) => markMessageRemoved(prev, evt.messageId))
      setDetail((prev) =>
        prev && prev.group.pinnedMessageId === evt.messageId
          ? { ...prev, group: { ...prev.group, pinnedMessageId: null }, pinnedMessage: null }
          : prev
      )
    } else if (evt.type === 'message:pinned') {
      setDetail((prev) =>
        prev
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
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              group: { ...prev.group, postingMode: evt.postingMode, autoPostSettings: evt.autoPostSettings },
            }
          : prev
      )
    }
  }, [])

  useGroupSocket(groupId || null, handleWsEvent, () => {
    if (groupId) void loadSelected(groupId)
  })

  const sendText = async (e: FormEvent) => {
    e.preventDefault()
    if (!groupId || !draft.trim() || sendBusy) return
    try {
      setSendBusy(true)
      setSendError('')
      const msg = await postCoachGroupMessage(groupId, { kind: 'text', body: draft })
      setMessages((prev) => appendUniqueMessage(prev, msg))
      setDraft('')
      void loadList()
    } catch (err: any) {
      setSendError(err.response?.data?.error || 'Could not send message')
    } finally {
      setSendBusy(false)
    }
  }

  const sendWeekSheet = async () => {
    if (!groupId || sendBusy) return
    try {
      setSendBusy(true)
      setSendError('')
      const msg = await postCoachGroupMessage(groupId, { kind: 'week_sheet', week: selectedWeek })
      setMessages((prev) => appendUniqueMessage(prev, msg))
      setSheetOpen(false)
      void loadList()
    } catch (err: any) {
      setSendError(err.response?.data?.error || 'Could not post week sheet')
    } finally {
      setSendBusy(false)
    }
  }

  const handlePin = async (messageId: string | null) => {
    if (!groupId) return
    try {
      const pinned = await pinCoachGroupMessage(groupId, messageId)
      setDetail((prev) =>
        prev ? { ...prev, group: { ...prev.group, pinnedMessageId: pinned?.id ?? null }, pinnedMessage: pinned } : prev
      )
    } catch {
      // Ignore transient errors.
    }
  }

  const handleRemove = async (messageId: string) => {
    if (!groupId || !window.confirm('Remove this message from the group?')) return
    try {
      await deleteCoachGroupMessage(groupId, messageId)
      setMessages((prev) => markMessageRemoved(prev, messageId))
    } catch {
      // Ignore transient errors.
    }
  }

  const handleReact = async (messageId: string, emoji: GroupReaction) => {
    if (!groupId) return
    try {
      const res = await toggleCoachGroupReaction(groupId, messageId, emoji)
      setMessages((prev) => applyReactionUpdate(prev, res.messageId, res.reactions, false))
    } catch {
      // Ignore transient errors.
    }
  }

  const handleFlagPain = async (userId: string, name: string) => {
    if (!detail) return
    if (!window.confirm(`Flag pain or injury for ${name}? This notifies the TRFC team and sends them a 1:1 note.`)) return
    try {
      await flagPain(detail.group.programSlug, userId)
      setFlagStatus(`Pain flag raised for ${name}.`)
    } catch (err: any) {
      setFlagStatus(err.response?.data?.error || 'Could not raise pain flag.')
    }
  }

  const updatePostingMode = async (postingMode: PostingMode) => {
    if (!groupId || settingsBusy) return
    try {
      setSettingsBusy(true)
      const updated = await updateCoachGroupSettings(groupId, { postingMode })
      setDetail((prev) => (prev ? { ...prev, group: updated } : prev))
    } finally {
      setSettingsBusy(false)
    }
  }

  const toggleAutoPost = async (key: AutoPostWinType, value: boolean) => {
    if (!groupId || !detail || settingsBusy) return
    try {
      setSettingsBusy(true)
      const updated = await updateCoachGroupSettings(groupId, {
        autoPostSettings: { ...detail.group.autoPostSettings, [key]: value },
      })
      setDetail((prev) => (prev ? { ...prev, group: updated } : prev))
    } finally {
      setSettingsBusy(false)
    }
  }

  if (listLoading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading groups…
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 font-bebas text-4xl text-chalk light:text-chalk-light">Groups</h1>
          <p className="m-0 mt-1 font-barlow text-sm text-fog light:text-fog-light">
            One group per program and gender. {places.used} of {places.limit} active places used across your groups.
          </p>
        </div>
      </div>

      {listError && <p className="m-0 text-red-500 font-barlow text-sm">{listError}</p>}

      {groups.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">
          No groups yet. Groups are created automatically when a program is assigned to you.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)_260px] items-start">
          {/* Left: group list */}
          <aside className="space-y-2 border border-white/10 light:border-black/10 p-3">
            <div className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-fog light:text-fog-light">
              Your groups ({groups.length})
            </div>
            <ul className="m-0 p-0 list-none space-y-1">
              {groups.map((g) => {
                const active = g.id === groupId
                return (
                  <li key={g.id}>
                    <Link
                      to={`/dashboard/coach/groups/${g.id}`}
                      className={`block px-3 py-2.5 no-underline border transition-colors ${
                        active
                          ? 'border-cta bg-cta/10 text-chalk light:text-chalk-light'
                          : 'border-transparent hover:bg-white/5 light:hover:bg-black/5 text-fog light:text-fog-light'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-barlow font-semibold text-sm text-chalk light:text-chalk-light truncate">
                          {groupTitle(g.programName, g.gender)}
                        </span>
                        {g.unreadCount > 0 && (
                          <span className="min-w-[1.25rem] px-1.5 py-0.5 text-center text-[10px] font-bold rounded-sm bg-accent text-ink">
                            {g.unreadCount > 99 ? '99+' : g.unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-barlow text-xs text-fog light:text-fog-light">
                        {g.activeCount} active · {g.coachPostsThisWeek}/{g.coachWeeklyTarget} posts this week
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </aside>

          {/* Middle: chat */}
          <section className="space-y-4 min-w-0">
            {chatError && <p className="m-0 text-red-500 font-barlow text-sm">{chatError}</p>}
            {flagStatus && <p className="m-0 text-accent light:text-accent-light font-barlow text-sm">{flagStatus}</p>}

            {chatLoading || !detail ? (
              <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
                <Loader className="animate-spin" size={16} /> Loading chat…
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10 light:border-black/10">
                  <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">
                    {groupTitle(detail.group.programName, detail.group.gender)}
                  </h2>
                  <span className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
                    {detail.group.postingMode === 'coaches_only' ? 'Coaches only' : 'Everyone can post'}
                  </span>
                </div>

                <PinnedBanner
                  message={detail.pinnedMessage}
                  canUnpin
                  onUnpin={() => handlePin(null)}
                />

                <div className="max-h-[520px] overflow-y-auto pr-1">
                  <GroupMessageList
                    messages={messages}
                    pinnedMessageId={detail.group.pinnedMessageId}
                    programSlug={detail.group.programSlug}
                    coachMode
                    onReact={handleReact}
                    onPin={(id) => handlePin(id === detail.group.pinnedMessageId ? null : id)}
                    onRemove={handleRemove}
                    onFlagPain={handleFlagPain}
                  />
                </div>

                {!detail.group.archivedAt && (
                  <div className="space-y-3 pt-3 border-t border-white/10 light:border-black/10">
                    <form onSubmit={sendText} className="space-y-2">
                      <textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        rows={3}
                        placeholder="Post to the group…"
                        className={inputClass}
                      />
                      {sendError && <p className="m-0 text-red-500 text-xs font-barlow">{sendError}</p>}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={sendBusy}
                          className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
                        >
                          {sendBusy ? 'Sending…' : 'Send'}
                        </button>
                        {detail.weeks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSheetOpen((o) => !o)}
                            className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light"
                          >
                            Post this week&apos;s sheet
                          </button>
                        )}
                      </div>
                    </form>

                    {sheetOpen && detail.weeks.length > 0 && (
                      <div className="p-3 border border-white/10 light:border-black/10 flex flex-wrap items-center gap-2">
                        <select
                          value={selectedWeek}
                          onChange={(e) => setSelectedWeek(Number(e.target.value))}
                          className="px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm"
                        >
                          {detail.weeks.map((w) => (
                            <option key={w.week} value={w.week}>
                              Week {w.week}: {w.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={sendBusy}
                          onClick={sendWeekSheet}
                          className="px-3 min-h-[40px] text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
                        >
                          Post sheet
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Right: summary & settings */}
          {detail && (
            <aside className="space-y-6 border border-white/10 light:border-black/10 p-4">
              <div className="space-y-2">
                <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">Group summary</h3>
                <dl className="m-0 space-y-1.5 font-barlow text-sm">
                  <div className="flex justify-between">
                    <dt className="text-fog light:text-fog-light">Active members</dt>
                    <dd className="m-0 text-chalk light:text-chalk-light font-semibold">{detail.stats.activeMembers}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-fog light:text-fog-light">Posted/reacted this week</dt>
                    <dd className="m-0 text-chalk light:text-chalk-light font-semibold">{detail.stats.activeInGroupThisWeek}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-fog light:text-fog-light">Your posts this week</dt>
                    <dd
                      className={`m-0 font-semibold ${
                        detail.stats.coachPostsThisWeek >= detail.stats.coachWeeklyTarget
                          ? 'text-emerald-300 light:text-emerald-700'
                          : 'text-amber-300 light:text-amber-700'
                      }`}
                    >
                      {detail.stats.coachPostsThisWeek} / {detail.stats.coachWeeklyTarget}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2 pt-4 border-t border-white/10 light:border-black/10">
                <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">
                  Quiet in group ({detail.stats.quietMembers.length})
                </h3>
                {detail.stats.quietMembers.length === 0 ? (
                  <p className="m-0 font-barlow text-xs text-fog light:text-fog-light">Everyone has been active recently.</p>
                ) : (
                  <ul className="m-0 p-0 list-none space-y-1.5 max-h-48 overflow-y-auto">
                    {detail.stats.quietMembers.map((q) => (
                      <li key={q.userId} className="flex items-center justify-between gap-2 font-barlow text-xs">
                        <Link
                          to={`/dashboard/coach/members/${encodeURIComponent(q.programSlug)}/${encodeURIComponent(q.userId)}`}
                          className="text-chalk light:text-chalk-light no-underline hover:underline truncate"
                        >
                          {q.name}
                        </Link>
                        <span className="shrink-0 text-fog light:text-fog-light">{formatQuietDays(q.daysQuiet)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-3 pt-4 border-t border-white/10 light:border-black/10">
                <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">Settings</h3>
                <div className="space-y-1.5">
                  <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">Who can post</div>
                  <div className="flex gap-2">
                    {(['everyone', 'coaches_only'] as PostingMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        disabled={settingsBusy}
                        onClick={() => updatePostingMode(mode)}
                        className={`flex-1 px-2 py-2 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase border ${
                          detail.group.postingMode === mode
                            ? 'border-accent text-accent light:border-accent-light light:text-accent-light'
                            : 'border-white/15 light:border-black/15 text-fog light:text-fog-light'
                        }`}
                      >
                        {mode === 'everyone' ? 'Everyone' : 'Coaches only'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">Auto-post wins</div>
                  {(Object.keys(AUTO_POST_LABELS) as AutoPostWinType[]).map((key) => (
                    <label key={key} className="flex items-center gap-2 font-barlow text-xs text-chalk light:text-chalk-light cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={settingsBusy}
                        checked={detail.group.autoPostSettings[key]}
                        onChange={(e) => toggleAutoPost(key, e.target.checked)}
                      />
                      <span>{AUTO_POST_LABELS[key]}</span>
                    </label>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  )
}
