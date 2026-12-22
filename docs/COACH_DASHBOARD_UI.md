# Coach dashboard UI/UX — full walkthrough

Everything under `/dashboard/coach` is a **coach-only** app shell. Layout matches the mockup structure; colour and type stay TRFC (`night`/`ink`/`chalk`, fire CTA, Bebas + Barlow).

---

## 1. Shell — how the whole app is framed

**Entry:** `PrivateRoute roles={['coach']}` → `CoachLayout` → nested routes in `App.tsx`.

### Layout chrome (Figma Phase A shell)

| Region | Behaviour |
|--------|-----------|
| **Page root** | `pageRoot`: full-height `bg-night` (dark) / light night, Barlow body text |
| **Left sidebar** (desktop `lg+`) | Sticky `bg-ink`, ~256px; TRFC + COACH badge + name; primary nav + “More” section |
| **Main** | Scrollable column; fluid left-aligned `coachContentShell` (`w-full max-w-[1600px]`, no `mx-auto`); mobile bottom pad clears tab bar (`coachShellPadBottom`) |
| **Mobile** | Sticky `CoachAppHeader` (TRFC + COACH + bell → Inbox); fixed `CoachBottomNav` — no hamburger drawer |

### Navigation (`coachNav.ts`)

**Primary** (bottom tabs on mobile; top of desktop rail):

1. Today (`/dashboard/coach`)
2. Tasks (`/week`)
3. Members (`/members`)
4. Programs (`/programs`)
5. More (`/more`) — mobile only as fifth tab; highlights when on More hub or any secondary route

**More / secondary** (desktop “More” section + More hub list):

- Groups, Schedule, Inbox, Commissions (`/pay`), Settings (`/profile`)

**More hub** (`/dashboard/coach/more`): account card → View profile; Coaching destination rows (Today…Commissions + Groups/Schedule/Inbox + Settings); Dark/Light appearance; Sign out.

**Active item (desktop):** `bg-cta text-cta-ink`. Idle: fog text, slight hover wash. Labels uppercase Barlow Condensed + Lucide icons. **Inbox** and **Groups** show unread pills on the desktop rail; mobile aggregates unread on the **More** tab badge.

**Footer of sidebar:** Back to site, theme toggle, Sign out.

**Special case — one member:** On `/programs/:slug/participants/:userId` or `/members/:slug/:userId`, the desktop rail swaps to `MemberMenu`. Mobile keeps the bottom tab bar; an in-page **2×3 tab grid** (`CoachMemberTabGrid`) reaches Summary / Training / Messages / Progress / Notes / Forms.

---

## 2. Shared design system (how screens look alike)

After design Phases A–E, most pages compose from `client/src/components/coach/ui/`:

| Primitive | Role |
|-----------|------|
| `CoachPageHeader` | Accent eyebrow + Bebas title + muted subline + optional right CTA |
| `CoachCard` | Bordered panel (`border-white/10`), padding, optional title row |
| `CoachStat` / `CoachStatGrid` | Big Bebas numbers in a 2→4 column grid |
| `CoachFilterTabs` | Pill filters; active = `bg-cta` |
| `CoachChip` | Status: quiet (amber), phase (accent), pain/urgent (red), neutral |
| `CoachPersonRow` | Initials avatar + name + detail + chip → member link |
| `CoachKvList` | Label/value rows (pay strip, batches, coming up) |
| `CoachAppHeader` | Mobile shell: TRFC + COACH badge + inbox bell |
| `CoachBottomNav` | Mobile five-tab bar (Today / Tasks / Members / Programs / More) |
| `CoachDestinationRow` | More-hub / list row: title, subline, optional badge, → |
| `CoachIntroHeader` | Figma page intro: eyebrow + Bebas title + subline |
| `CoachGlanceStat` / `CoachGlanceRow` | Compact 3-up glance cells |
| `CoachPriorityRow` | Avatar + name/detail + REVIEW/REACH OUT chip |
| `CoachProgressBar` | Label, percent, CTA fill track |
| `CoachActionCard` | UP NEXT task card with full-width CTA |
| `CoachMemberCard` | Members list card: avatar, status, Open member, optional select |
| `CoachMemberTabGrid` | 2×3 in-page member workspace tabs |
| `CoachProgramCard` | Programs list featured/compact cards |
| `CoachCommissionRow` | Pay earnings breakdown row |
| `CoachInboxRow` | Inbox conversation row with chips + waiting meta |

**Typography:** Bebas for page/section titles; Barlow Condensed uppercase for buttons/eyebrows; Barlow for body.

**Surfaces:** Dark default; light mode via `light:` variants. Cards are **borders**, not heavy shadows. CTAs use `bg-cta`; secondary actions use outline borders. Touch targets ~44px.

---

## 3. Screen-by-screen

### Today (Home) — `/dashboard/coach` (`CoachOverview.tsx`)

**Purpose:** “Who needs me today?” (Figma Phase B)

**Data:** overview API, wins, week (tasks + Sunday), sessions, review queue — same fetches as before.

**Layout (top → bottom):**

1. **Intro** — date eyebrow + “Let’s build momentum.” + coach first-name subline
2. **Daily coaching focus** — program headline + week + places (omitted if no headline)
3. **Today at a glance** — 3 cells: active members, open duties (“Tasks today”), check-in rate %; reply/check-in note under
4. **Needs your eye** — View tasks → `/week`; filters All / Review / Quiet / Phase / Pain; priority rows (review queue + reach-outs)
5. **Encouragement strip** + **Progress worth celebrating** (top win or active-members fallback)
6. **Side (desktop):** WinsFeed (congrats/write reply), pay strip, Coming up
7. **Below fold:** full Needs review list + attention flags, activity chart

**UX:** First viewport = momentum + triage; wins actions and chart stay available.

---

### Tasks (My week) — `/dashboard/coach/week` (`CoachWeek.tsx`)

**Purpose:** Weekly duty checklist styled as Figma Tasks (aggregate week API, not per-member todos).

1. **Intro** — “Your daily game plan” / “One task. Real impact.”
2. **Filters** — Open · N / All / Done (`posts` clear when `met`; other duties clear when `count === 0`)
3. **Progress bar** — cleared duties / total
4. **Up next** — `CoachActionCard` per task (category from id, Open → `task.href`)
5. **Journey** — stage chips (current accent-bordered)
6. **Posts log** — X of target + this week’s posts

---

### Programs — list & detail (Phase D)

**List** (`CoachPrograms.tsx`): Figma Programs board (`5:18`), honest API mapping.

- **Intro** — “THE RIGHT NEXT CHALLENGE.” + places subline (no coach self-assign copy)
- **Search** — client filter on program name
- **Tabs** — All / Quiet / Running (`CoachFilterTabs`; no Strength/Conditioning taxonomy)
- **Cards** — first match = featured `CoachProgramCard`; rest compact; CTA “Open program →”
- Footnote: coaches cannot add/remove assignments

**Detail** (`CoachProgramDetail.tsx`): Figma Program detail (`5:22`).

- Cover (name + description/objectives) + glance (`totalWeeks`, max days/week, `durationLabel`)
- Week at a glance from `weeksPreview`; **View roster** scrolls to `#program-roster`
- Below: Batches, Groups & schedule, Private notes + Report, Members table + filters — same handlers

Helpers: `programListFilter` in `components/coach/programs/`.

---

### Members — `/dashboard/coach/members` (`CoachMembers.tsx`)

**Purpose:** Cross-program roster with flags and broadcast (Figma Phase C).

- **Intro** — “Coaching starts here.” + places subline; CTA “New message” / “Message N selected”
- **Search** — name field
- **Attention tabs** — All · N / Needs attention · N / On track (`quiet` or flags = needs)
- **More filters** — collapsible (flags, sort, stage, gender, program, batch)
- **Cards** — avatar, program·week, NEEDS A NUDGE / NEEDS ATTENTION / ON TRACK, Open member; checkbox select
- **Roster detail** (`lg+`) — full table (compliance, flags, activity, you wrote)
- Dialog to message selected (cap 70)

---

### Groups — `/dashboard/coach/groups` (`CoachGroups.tsx`) (Phase E)

**No Figma board** — kit-aligned with A–D intros. Uses the same fluid shell as other coach pages.

- **Intro** — “Lead the room.” + places subline
- **Three panes (desktop):**

| Left `GroupListPane` | Center `GroupChatPane` | Right `GroupSidePane` |
|----------------------|------------------------|------------------------|
| Groups + unread; CTA fill when active; places footnote | Title, posts X/Y chip, pinned, messages, composer + week sheet | Summary kv, quiet members, posting mode + auto-post wins |

**Live:** WebSocket updates messages/pins/reactions/settings. Coach can pin, remove, react, flag pain → 1:1 + admin. Shared `GroupMessageList` unchanged (also used by members).

Mobile: same panes stack list → chat → side.

---

### Schedule — `/dashboard/coach/schedule` (`CoachSchedule.tsx`) (Phase E)

**No Figma board** — kit intro + program selector; three `CoachCard`s.

1. **Sunday check-in** — Zoom, agenda fields, save; attendance selects; recording + recap
2. **Sessions** — create Q&A / graduation / Saturday run; list + cancel
3. **Availability** — reply note + weekday toggles (default 09:00–17:00 Nairobi)

Logic stays on the page; `scheduleUi` field/button chrome matches Programs/Members.

---

### Commissions — `/dashboard/coach/pay` (`CoachPay.tsx`) (Phase D)

Figma Commissions board (`5:26`); currency **KES**.

- **Intro** — “Coach with purpose.”; page title **Commissions**
- **Period** — months from `commissions[].createdAt` + All time (client-only)
- **Total** — sum of non-`reversed` amounts in period; Paid / Pending (`pending`+`approved`) pair
- **Breakdown** — `CoachCommissionRow` (name, date · program, KES, status)
- **Payouts** — unchanged M-Pesa receipts card
- Muted footnote: 30% / M-Pesa explanation

Helpers: `payHelpers` in `components/coach/pay/`. Home’s “My pay, 3 parts” strip remains layout-only retention preview.

---

### Inbox — `/dashboard/coach/inbox` (`CoachInbox.tsx`) (Phase E)

**No Figma board** — kit-aligned.

- **Intro** — “Stay close to your people.” + New message CTA
- Search field + filter tabs (All / Waiting / Overdue / Unread) — same IDs / `inboxFilters`
- Rows via `CoachInboxRow` → member Messages (`#messages`)
- Unread / Overdue chips; waiting time shown

---

### More hub — `/dashboard/coach/more` (`CoachMore.tsx`) (Phase E)

**Figma Coach menu** (`5:30`). Account card → View profile; Coaching destinations (incl. Groups/Schedule/Inbox beyond Figma’s Commissions-only list); Appearance Dark/Light; Sign out.

---

### Settings — `/dashboard/coach/profile` (`CoachProfile.tsx`) (Phase E)

**No Figma board** — kit migrated. Narrower (`max-w-2xl`).

- **Intro** — Settings
- Account `CoachCard` + `CoachKvList`
- Welcome template + saved replies in cards (`embedded` editors)
- Sign out outline button

---

### One member — `/programs/.../participants/...` or `/members/.../...` (`CoachParticipant.tsx`)

**Figma Phase C workspace.** Back → All members; avatar + name + “Member since … · stage”; in-page **tab grid**; desktop rail still uses `MemberMenu`.

| Tab | Content |
|-----|---------|
| Summary | Overview: check-in CTA if unreviewed, glance stats, current program card, quick actions to Notes/Progress; then compliance/flags/profile/freeze |
| Training | Sessions/check-ins + review controls |
| Messages | 1:1 thread, saved replies, pain flag |
| Progress | Photos / weigh-ins |
| Notes | Coach-private notes |
| Forms | Finder answers |

Phase warning banner when needed. Tab labels unchanged (tests).

---

## 4. Information architecture (how pieces connect)

```mermaid
flowchart TB
  Shell[CoachLayout sidebar]
  Home[Home triage]
  Week[My week tasks]
  Programs[Programs read-only]
  Members[Members roster]
  Groups[Groups 3-pane]
  Schedule[Schedule Sunday]
  Pay[My pay ledger]
  Inbox[Inbox 1-1]
  Member[One member tabs]

  Shell --> Home
  Shell --> Week
  Shell --> Programs
  Shell --> Members
  Shell --> Groups
  Shell --> Schedule
  Shell --> Pay
  Shell --> Inbox
  Home -->|person rows| Member
  Week -->|Open links| Members
  Week -->|Open links| Groups
  Week -->|Open links| Schedule
  Programs -->|Open program| Programs
  Programs -->|group links| Groups
  Members -->|row| Member
  Inbox -->|thread| Member
  Groups -->|quiet name| Member
```

---

## 5. UX patterns (consistent behaviours)

- **Deep links:** Tasks, quiet lists, inbox, and wins all open the member (or Groups/Schedule) without hunting.
- **Counts before action:** Needs you tabs, My week tasks, group posts X/3, inbox tab counts.
- **Status colour:** Amber = quiet/watch; red = pain/overdue; accent/CTA = primary action or “on track” posts.
- **Density:** Home/Groups first viewport is triage; heavy tables and review sit lower or in dedicated screens.
- **Mobile:** Drawer nav; cards stack; Groups/Home columns become single column; 44px controls.
- **Theme:** Same components in light/dark via `light:` token pairs.
- **Empty states:** Plain fog sentences inside cards (“Nobody here right now”, “No posts yet”).

---

## 6. What is *not* on the coach UI (by design)

- Admin: result-bonus verify, assign coaches, create programs/batches
- Member phone Training/Community boards (skipped in mockup scope)
- Coach cannot freeze a member (member freezes themselves)
- Coach cannot edit shared program content

---

**In one line:** The coach dashboard is a dark TRFC-branded shell with nine primary destinations; Home and Groups are the densest working surfaces; Programs/Schedule/Week are ops cards; Members/Inbox feed the one-member workspace; Pay is the ledger; More/Settings close the loop — all wired through the shared UI kit after Phases A–E. Figma covers Today through Coach menu (`5:30`); Groups/Schedule/Inbox/Settings are kit-aligned without dedicated boards.

## Key source files

| Area | Path |
|------|------|
| Layout | `client/src/components/coach/CoachLayout.tsx` |
| Nav | `client/src/components/coach/coachNav.ts` |
| UI kit | `client/src/components/coach/ui/` |
| Routes | `client/src/App.tsx` |
| Design tokens | `client/src/DESIGN_TOKENS.md` |
