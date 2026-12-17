import { FormEvent, useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader } from 'lucide-react'
import { flagPain } from '../../api/coaches'
import {
  appendUniqueMessage,
  applyReactionUpdate,
  deleteCoachGroupMessage,
  getCoachGroupDetail,
  getCoachGroupMessages,
  getCoachGroups,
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
import GroupChatPane from '../../components/coach/groups/GroupChatPane'
import GroupListPane from '../../components/coach/groups/GroupListPane'
import GroupSidePane from '../../components/coach/groups/GroupSidePane'
import { CoachIntroHeader, coachSectionGap } from '../../components/coach/ui'
import { useGroupSocket, type GroupWsIncoming } from '../../hooks/useGroupSocket'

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
    if (!window.confirm(`Flag pain or injury for ${name}? This notifies the TRFC team and sends them a 1:1 note.`))
      return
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
    <div className={coachSectionGap}>
      <CoachIntroHeader
        eyebrow="Built together"
        title="Lead the room."
        subline={`One group per program and gender. ${places.used} of ${places.limit} places · Active across your groups.`}
      />

      {listError && <p className="m-0 text-red-500 font-barlow text-sm">{listError}</p>}

      {groups.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">
          No groups yet. Groups are created automatically when a program is assigned to you.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)_280px] items-start">
          <GroupListPane groups={groups} activeId={groupId} places={places} />
          <GroupChatPane
            detail={detail}
            messages={messages}
            chatLoading={chatLoading}
            chatError={chatError}
            flagStatus={flagStatus}
            draft={draft}
            onDraftChange={setDraft}
            sendBusy={sendBusy}
            sendError={sendError}
            sheetOpen={sheetOpen}
            onToggleSheet={() => setSheetOpen((o) => !o)}
            selectedWeek={selectedWeek}
            onSelectedWeek={setSelectedWeek}
            onSendText={(e) => void sendText(e)}
            onSendWeekSheet={() => void sendWeekSheet()}
            onPin={(id) => void handlePin(id)}
            onRemove={(id) => void handleRemove(id)}
            onReact={(id, emoji) => void handleReact(id, emoji)}
            onFlagPain={(userId, name) => void handleFlagPain(userId, name)}
          />
          {detail && (
            <GroupSidePane
              detail={detail}
              settingsBusy={settingsBusy}
              onPostingMode={(mode) => void updatePostingMode(mode)}
              onToggleAutoPost={(key, value) => void toggleAutoPost(key, value)}
            />
          )}
        </div>
      )}
    </div>
  )
}
