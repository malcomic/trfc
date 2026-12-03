import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { MemberProfileSummary, MemberTag } from '../../../api/coaches'

/** What the side menu shows about the member whose page is open. */
export interface MemberSidebarInfo {
  name: string
  programName: string
  programSlug: string
  stageLabel: string | null
  weekLine: string | null
  tags: MemberTag[]
  profile: MemberProfileSummary | null
}

interface MemberPageContextValue {
  info: MemberSidebarInfo | null
  setInfo: (info: MemberSidebarInfo | null) => void
}

const MemberPageContext = createContext<MemberPageContextValue>({ info: null, setInfo: () => undefined })

export function MemberPageProvider({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState<MemberSidebarInfo | null>(null)
  const value = useMemo(() => ({ info, setInfo }), [info])
  return <MemberPageContext.Provider value={value}>{children}</MemberPageContext.Provider>
}

export function useMemberSidebarInfo(): MemberSidebarInfo | null {
  return useContext(MemberPageContext).info
}

/** The member page calls this once its data has loaded so the side menu can show the summary block. */
export function usePublishMemberSidebar(info: MemberSidebarInfo | null) {
  const { setInfo } = useContext(MemberPageContext)
  useEffect(() => {
    setInfo(info)
  }, [info, setInfo])
  useEffect(() => () => setInfo(null), [setInfo])
}
