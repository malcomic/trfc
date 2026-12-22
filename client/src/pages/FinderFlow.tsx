import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FINDER_BODY_SLOTS, FINDER_STORY_SLOTS, getSiteImages, type SiteImages } from '../api/siteImages'
import { resolveResultSlides } from '../content/finder/storySlides'
import {
  beaconFinderFunnelEvent,
  createFinderCheckout,
  lookupFinderIdentity,
  postFinderFunnelEvent,
  upsertFinderLead,
} from '../api/finder'
import { buildFinderFunnelEvent } from '../content/finder/funnel'
import { initializePaystack, initiateSTKPush, verifyPaystack } from '../api/payments'
import { openPaystackCheckout } from '../utils/paystackInline'
import { enrollProgram } from '../api/programs'
import { joinErrorCode, joinErrorMessage } from '../utils/joinError'
import { saveAuthPrefill } from '../utils/authPrefill'
import { prefetchRegisterMetadata } from '../utils/authMetadataCache'
import { trackMetaInitiateCheckout, trackMetaLead } from '../utils/metaPixel'
import { ChoiceList, MultiChoiceList } from '../components/finder/ChoiceList'
import DateOrSkip from '../components/finder/DateOrSkip'
import FinderBuildingProgress from '../components/finder/FinderBuildingProgress'
import FinderThanksProgress from '../components/finder/FinderThanksProgress'
import FinderChart from '../components/finder/FinderChart'
import FinderCheckout, { type FinderPayMethod } from '../components/finder/FinderCheckout'
import FinderEnergySheet from '../components/finder/FinderEnergySheet'
import FinderMessage from '../components/finder/FinderMessage'
import { FinderLengthField, FinderMassField } from '../components/finder/FinderNumberField'
import FinderMpesaWaiting from '../components/finder/FinderMpesaWaiting'
import FinderOffer from '../components/finder/FinderOffer'
import FinderPayFailed from '../components/finder/FinderPayFailed'
import FinderPaySuccess from '../components/finder/FinderPaySuccess'
import FinderResultTimeline from '../components/finder/FinderResultTimeline'
import FinderShell from '../components/finder/FinderShell'
import FinderTestimonial from '../components/finder/FinderTestimonial'
import MainStart from '../components/finder/MainStart'
import PhotoCarousel from '../components/finder/PhotoCarousel'
import ProgressShapeChoices from '../components/finder/ProgressShapeChoices'
import TruthReply from '../components/finder/TruthReply'
import {
  getMessageInterstitial,
  getTestimonialInterstitial,
  interstitialCta,
  isMessageStep,
} from '../content/finder/interstitials'
import { computeGoalWindow } from '../content/finder/goalWindow'
import { replyBody } from '../content/finder/replies'
import {
  ACTIVITY_OPTIONS,
  AGE_OPTIONS,
  BUILDING_SHEET_QUESTIONS,
  CARDIO_OPTIONS,
  EATING_OUT_OPTIONS,
  ENERGY_DAYS_OPTIONS,
  ENERGY_WHEN_OPTIONS,
  ENERGY_WORKOUT_OPTIONS,
  FAT_AREA_OPTIONS_MEN,
  FAT_AREA_OPTIONS_WOMEN,
  FOOD_OPTIONS,
  GOAL_OPTIONS,
  GYM_OPTIONS,
  H5_OPTIONS,
  HEARD_OPTIONS,
  HIKE_LEVEL_OPTIONS,
  HIKE_TARGET_OPTIONS,
  HOME_KIT_OPTIONS,
  LIFT_OPTIONS,
  MEALS_OPTIONS,
  MUSCLE_ADD_OPTIONS,
  MUSCLE_AREA_OPTIONS,
  PAIN_OPTIONS,
  RACE_BEFORE_OPTIONS,
  RACE_OPTIONS,
  RUN_DAYS_OPTIONS,
  RUN_DISTANCE_OPTIONS,
  SESSION_OPTIONS,
  SLEEP_OPTIONS,
  STOPPED_OPTIONS,
  STRESS_OPTIONS,
  SUPPORT_OPTIONS,
  TRAIN_DAYS_OPTIONS,
  TRAIN_WHERE_OPTIONS,
  VERSION_OPTIONS,
  WATER_OPTIONS,
  WITH_SOMEONE_OPTIONS,
  YES_NO,
  stepMeta,
  stepTitle,
} from '../content/finder/questions'
import { matchFinder } from '../content/finder/match'
import { isFinderStepDisabled, nextStep } from '../content/finder/schema'
import {
  clearFinderDraft,
  emptyDraft,
  loadFinderDraft,
  saveFinderDraft,
} from '../content/finder/storage'
import type { FinderAnswers, FinderDraft, FinderStepId } from '../content/finder/types'

/** Move drafts stuck on disabled lifestyle/social steps onto the lean path. */
function escapeDisabledFinderStep(draft: FinderDraft): FinderDraft {
  if (!isFinderStepDisabled(draft.stepId)) return draft
  const next = nextStep(draft.stepId, draft.answers)
  if (!next || next === draft.stepId) return draft
  return { ...draft, stepId: next, updatedAt: new Date().toISOString() }
}
import { formatKsh, type CatalogProgram } from '../content/programs'
import { getProgramCatalog } from '../api/programCatalog'
import { useAuth } from '../context/AuthContext'

const inputClass =
  'w-full min-h-[52px] px-3.5 rounded-[10px] border-[1.5px] border-cta bg-[#fff8e3] text-night font-barlow text-[16px] outline-none'

export default function FinderFlow() {
  const navigate = useNavigate()
  const { user, isLoading: authLoading } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [draft, setDraft] = useState<FinderDraft>(() =>
    escapeDisabledFinderStep(loadFinderDraft() ?? emptyDraft())
  )
  const [, setHistory] = useState<FinderStepId[]>(() => {
    const d = escapeDisabledFinderStep(loadFinderDraft() ?? emptyDraft())
    return (['Main', d.stepId].filter((v, i, a) => a.indexOf(v) === i) as FinderStepId[])
  })
  const [bodyImages, setBodyImages] = useState<SiteImages>({})
  const [buildingDone, setBuildingDone] = useState(false)
  const [catalog, setCatalog] = useState<CatalogProgram[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pendingH5, setPendingH5] = useState<string | undefined>()
  const [payMethod, setPayMethod] = useState<FinderPayMethod>('mpesa')
  const [offerBatchFull, setOfferBatchFull] = useState(false)
  const [checkoutSession, setCheckoutSession] = useState<{
    signupId: string
    amount: number
    phone: string
    checkoutRequestId: string
    paystackReference?: string
  } | null>(null)
  const paystackReturnHandled = useRef(false)

  const onOfferBatchFullChange = useCallback((full: boolean) => {
    setOfferBatchFull(full)
  }, [])

  const stepId = draft.stepId
  const answers = draft.answers
  const interstitial = replyBody(stepId, answers)

  useEffect(() => {
    void getSiteImages([...FINDER_BODY_SLOTS, ...FINDER_STORY_SLOTS])
      .then(setBodyImages)
      .catch(() => undefined)
    void getProgramCatalog().then(setCatalog).catch(() => undefined)
  }, [])

  useEffect(() => {
    saveFinderDraft(draft)
  }, [draft])

  const match = useMemo(() => {
    if (!catalog.length) return null
    try {
      return matchFinder(answers, catalog)
    } catch {
      return null
    }
  }, [answers, catalog])

  const goalWindow = useMemo(
    () => computeGoalWindow(answers, match?.program ?? null),
    [answers, match]
  )

  const title =
    stepId === 'Chart' || stepId === 'Result'
      ? goalWindow.headline
      : stepTitle(stepId, answers, draft.identity?.isReturning)

  useEffect(() => {
    if (!match) return
    setDraft((prev) => {
      const nextDerived = {
        programId: match.program.id,
        eliteProgramId: match.elite?.id ?? null,
      }
      if (
        prev.derived?.programId === nextDerived.programId &&
        prev.derived?.eliteProgramId === nextDerived.eliteProgramId
      ) {
        return prev
      }
      return { ...prev, derived: nextDerived }
    })
  }, [match])

  const setAnswers = (patch: Partial<FinderAnswers>) =>
    setDraft((prev) => ({ ...prev, answers: { ...prev.answers, ...patch } }))

  const funnelCtx = useCallback(
    () => ({
      answers,
      programId: draft.derived?.programId ?? match?.program.id ?? null,
      isReturning: draft.identity?.isReturning,
    }),
    [answers, draft.derived?.programId, draft.identity?.isReturning, match]
  )

  const trackFunnel = useCallback(
    (trackedStep: FinderStepId, event: 'view' | 'complete' | 'abandon') => {
      if (isFinderStepDisabled(trackedStep)) return
      const payload = buildFinderFunnelEvent(trackedStep, event, funnelCtx())
      if (event === 'abandon') {
        beaconFinderFunnelEvent(payload)
        return
      }
      void postFinderFunnelEvent(payload).catch(() => undefined)
    },
    [funnelCtx]
  )

  const abandonRef = useRef({ stepId, trackFunnel })
  abandonRef.current = { stepId, trackFunnel }
  const redirectingToAuthRef = useRef(false)

  useEffect(() => {
    trackFunnel(stepId, 'view')
  }, [stepId, trackFunnel])

  // Resume / race: never leave the user on a disabled lifestyle/social step.
  useEffect(() => {
    if (!isFinderStepDisabled(stepId)) return
    setDraft((prev) => escapeDisabledFinderStep(prev))
  }, [stepId])

  useEffect(() => {
    const onHide = () => {
      if (redirectingToAuthRef.current) return
      const { stepId: current, trackFunnel: track } = abandonRef.current
      if (current === 'Success') return
      track(current, 'abandon')
    }
    window.addEventListener('pagehide', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      onHide()
    }
  }, [])

  const go = (next: FinderStepId) => {
    trackFunnel(stepId, 'complete')
    setError('')
    setHistory((h) => [...h, next])
    setDraft((prev) => ({ ...prev, stepId: next }))
  }

  /** Jump back to Checkout without stacking duplicate history entries. */
  const returnToCheckout = () => {
    trackFunnel(stepId, 'complete')
    setError('')
    setHistory((h) => {
      const idx = h.lastIndexOf('Checkout')
      return idx >= 0 ? h.slice(0, idx + 1) : [...h, 'Checkout']
    })
    setDraft((prev) => ({ ...prev, stepId: 'Checkout' }))
  }

  const back = () => {
    setError('')
    setHistory((h) => {
      if (h.length < 2) {
        navigate('/find-my-program')
        return h
      }
      const nextHist = h.slice(0, -1)
      const prev = nextHist[nextHist.length - 1]!
      setDraft((d) => ({ ...d, stepId: prev }))
      return nextHist
    })
  }

  const continueFrom = async () => {
    if (stepId === 'Email') {
      await submitIdentity()
      return
    }
    if (stepId === 'Offer') {
      await submitOffer()
      return
    }
    if (stepId === 'Checkout') {
      if (payMethod === 'mpesa') await startMpesaCheckout()
      else await startPaystackCheckout(payMethod)
      return
    }
    if (stepId === 'Success') {
      openProgram()
      return
    }
    const next = nextStep(stepId, answers)
    if (next) go(next)
  }

  const submitIdentity = async () => {
    setBusy(true)
    setError('')
    try {
      const res = await lookupFinderIdentity({
        email: answers.email,
        phone: answers.phone,
      })
      setDraft((prev) => ({
        ...prev,
        identity: {
          isReturning: res.isReturning,
          email: res.email ?? answers.email,
          phone: res.phone ?? answers.phone,
        },
      }))
      go(res.isReturning ? 'EmailBack' : 'Chart')
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Could not check your details')
    } finally {
      setBusy(false)
    }
  }

  const quizPayload = () => ({ version: 2 as const, answers, derived: draft.derived })

  const openProgram = useCallback(() => {
    const program = match?.program
    clearFinderDraft()
    setCheckoutSession(null)
    navigate('/dashboard', {
      state: program ? { joined: program.id, joinedName: program.name } : undefined,
    })
  }, [match, navigate])

  const openInviteFromSuccess = useCallback(() => {
    clearFinderDraft()
    setCheckoutSession(null)
    navigate('/dashboard', {
      state: {
        openInvite: true,
        deferWelcomeAutoOpen: true,
        source: 'finder_success',
      },
    })
  }, [navigate])

  /** Persist draft and send logged-out users to login (returning) or register (new). */
  const requireAuthForFinder = useCallback(
    (resumeStep: FinderStepId) => {
      if (authLoading) return false
      if (user) return true

      redirectingToAuthRef.current = true
      const nextDraft: FinderDraft = {
        ...draft,
        stepId: resumeStep,
        updatedAt: new Date().toISOString(),
      }
      saveFinderDraft(nextDraft)

      const email = (answers.email || draft.identity?.email || '').trim()
      const phone = (answers.phone || draft.identity?.phone || '').trim()
      const name = (answers.name || '').trim()
      saveAuthPrefill({ email, phone, name })
      const params = new URLSearchParams({ redirect: '/find-my-program/start' })

      navigate(draft.identity?.isReturning ? `/login?${params}` : `/register?${params}`)
      return false
    },
    [user, authLoading, draft, answers, navigate]
  )

  // Stale session / resume: Checkout requires a logged-in member.
  useEffect(() => {
    if (authLoading) return
    if (stepId === 'Checkout' && !user) {
      requireAuthForFinder('Checkout')
    }
  }, [stepId, user, authLoading, requireAuthForFinder])

  // Warm registration form metadata once a logged-out user reaches Offer.
  useEffect(() => {
    if (stepId === 'Offer' && !authLoading && !user) {
      prefetchRegisterMetadata()
    }
  }, [stepId, authLoading, user])

  // Lean lead capture once the member reaches Offer (finished onboarding, not paid yet).
  useEffect(() => {
    if (stepId !== 'Offer' || !match) return
    const email = (answers.email || draft.identity?.email || '').trim()
    if (!email) return
    void upsertFinderLead({
      email,
      name: answers.name?.trim() || undefined,
      program: match.program.id,
    })
      .then((lead) => {
        if (lead?.id) trackMetaLead(lead.id, match.program.id)
      })
      .catch(() => undefined)
  }, [stepId, match, answers.email, answers.name, draft.identity?.email])

  const submitOffer = async () => {
    if (!match) return
    const program = match.program
    const isFree = Number(program.page.price ?? 0) === 0
    if (!isFree) {
      if (!requireAuthForFinder('Checkout')) return
      go('Checkout')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (!requireAuthForFinder('Offer')) return
      await enrollProgram(program.id, quizPayload())
      clearFinderDraft()
      navigate('/dashboard', { state: { joined: program.id, joinedName: program.name } })
    } catch (err: any) {
      setError(joinErrorMessage(err, 'Could not enroll'))
    } finally {
      setBusy(false)
    }
  }

  const startMpesaCheckout = async () => {
    if (!match) return
    if (!requireAuthForFinder('Checkout')) return
    setBusy(true)
    setError('')
    try {
      const session = await ensureFinderSignup()
      if (!session) return

      const stk = await initiateSTKPush({
        phone: session.phone,
        amount: session.amount,
        signupId: session.signupId,
      })
      if (!stk.checkoutRequestId) {
        setError('Could not start M-Pesa. Please try again.')
        go('Failed')
        return
      }
      setCheckoutSession({
        signupId: session.signupId,
        amount: session.amount,
        phone: session.phone,
        checkoutRequestId: stk.checkoutRequestId,
      })
      go('MpesaWaiting')
    } catch (err: any) {
      if (joinErrorCode(err)) {
        // The program cannot take this member right now. That is not a payment failure, so stay on checkout.
        setError(joinErrorMessage(err, 'Could not start checkout'))
        return
      }
      if (err?.code === 'phone') {
        setError('Add a phone number so we can send the M-Pesa prompt')
        return
      }
      if (err?.code === 'name') {
        setError(err.message)
        return
      }
      setError(
        err?.response?.data?.error ||
          err?.response?.data?.customerMessage ||
          'Could not start checkout'
      )
      go('Failed')
    } finally {
      setBusy(false)
    }
  }

  const ensureFinderSignup = async () => {
    if (!match) throw new Error('No program match')
    const program = match.program
    const phone = (answers.phone || draft.identity?.phone || '').trim()
    if (!phone) {
      throw Object.assign(new Error('Add a phone number to continue'), { code: 'phone' })
    }
    if (!(answers.name || '').trim()) {
      throw Object.assign(new Error('Add your name to continue'), { code: 'name' })
    }

    let signupId = checkoutSession?.signupId || ''
    let amount = checkoutSession?.amount ?? 0
    let payPhone = checkoutSession?.phone || phone

    if (!signupId) {
      const checkout = await createFinderCheckout({
        name: answers.name || 'Member',
        phone,
        email: answers.email,
        program: program.id,
        tier: 'plus',
        quizAnswers: quizPayload(),
      })
      if (!checkout.amount || checkout.amount <= 0) {
        clearFinderDraft()
        navigate('/dashboard', { state: { joined: program.id, joinedName: program.name } })
        return null
      }
      signupId = checkout.signupId
      amount = checkout.amount
      payPhone = checkout.phone || phone
      trackMetaInitiateCheckout(checkout.signupId, checkout.amount, [
        { id: `program_${checkout.program}_${checkout.tier}`, quantity: 1, item_price: checkout.amount },
      ])
    }

    setCheckoutSession({
      signupId,
      amount,
      phone: payPhone,
      checkoutRequestId: checkoutSession?.checkoutRequestId || '',
      paystackReference: checkoutSession?.paystackReference,
    })
    return { signupId, amount, phone: payPhone }
  }

  const startPaystackCheckout = async (method: 'card' | 'airtel') => {
    if (!match) return
    if (!requireAuthForFinder('Checkout')) return
    setBusy(true)
    setError('')
    try {
      const email = (answers.email || draft.identity?.email || user?.email || '').trim()
      if (!email || !email.includes('@')) {
        setError('Add your email to pay by card or Airtel Money')
        return
      }

      const session = await ensureFinderSignup()
      if (!session) return

      const init = await initializePaystack({
        signupId: session.signupId,
        method,
        email,
      })
      setCheckoutSession({
        signupId: session.signupId,
        amount: session.amount,
        phone: session.phone,
        checkoutRequestId: '',
        paystackReference: init.reference,
      })

      const result = await openPaystackCheckout({
        publicKey: init.publicKey,
        accessCode: init.accessCode,
        authorizationUrl: init.authorizationUrl,
        reference: init.reference,
      })

      if (result.outcome === 'redirect') return

      if (result.outcome === 'closed') {
        const verified = await verifyPaystack(init.reference).catch(() => null)
        if (verified?.payment_status === 'paid') {
          setCheckoutSession({
            signupId: session.signupId,
            amount: session.amount,
            phone: session.phone,
            checkoutRequestId: '',
            paystackReference: init.reference,
          })
          go('Success')
          return
        }
        return
      }

      const verified = await verifyPaystack(result.reference)
      if (verified.payment_status === 'paid') {
        setCheckoutSession({
          signupId: session.signupId,
          amount: verified.amount ?? session.amount,
          phone: session.phone,
          checkoutRequestId: '',
          paystackReference: verified.reference,
        })
        go('Success')
        return
      }
      go('Failed')
    } catch (err: any) {
      if (joinErrorCode(err)) {
        setError(joinErrorMessage(err, 'Could not start checkout'))
        return
      }
      if (err?.code === 'phone' || err?.code === 'name') {
        setError(err.message)
        return
      }
      setError(err?.response?.data?.error || 'Could not start payment')
      go('Failed')
    } finally {
      setBusy(false)
    }
  }

  const retryPayment = () => {
    if (payMethod === 'mpesa') void startMpesaCheckout()
    else void startPaystackCheckout(payMethod)
  }

  // Resume after Paystack redirect: ?paystack_ref=...
  useEffect(() => {
    const ref = searchParams.get('paystack_ref')
    if (!ref || paystackReturnHandled.current || authLoading) return
    if (!user) {
      requireAuthForFinder('Checkout')
      return
    }
    paystackReturnHandled.current = true
    setBusy(true)
    setError('')
    void (async () => {
      try {
        const verified = await verifyPaystack(ref)
        setCheckoutSession((prev) => ({
          signupId: verified.signupId || prev?.signupId || '',
          amount: verified.amount ?? prev?.amount ?? 0,
          phone: prev?.phone || answers.phone || '',
          checkoutRequestId: '',
          paystackReference: verified.reference,
        }))
        setPayMethod((prev) => (prev === 'mpesa' ? 'card' : prev))
        setSearchParams({}, { replace: true })
        if (verified.payment_status === 'paid') go('Success')
        else go('Failed')
      } catch {
        setSearchParams({}, { replace: true })
        setError('Could not confirm your payment. Try again or choose another method.')
        go('Failed')
      } finally {
        setBusy(false)
      }
    })()
    // Intentionally once per landing with paystack_ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, authLoading, user])

  const canContinue = (): boolean => {
    switch (stepId) {
      case 'Progress':
        return !!answers.progressShape
      case 'Goal':
        return !!answers.goal
      case 'Race':
        return !!answers.raceDistance
      case 'Version':
        return !!answers.sex
      case 'Age':
        return !!answers.age
      case 'Height':
        return typeof answers.heightCm === 'number' && answers.heightCm > 100
      case 'Weight':
        return typeof answers.weightKg === 'number' && answers.weightKg > 30
      case 'Name':
        return !!answers.name?.trim()
      case 'GoalWeight':
        return typeof answers.goalWeightKg === 'number' && answers.goalWeightKg > 30
      case 'MuscleGoal':
        return !!answers.muscleAddKg
      case 'FatAreas':
        return (answers.fatAreas?.length ?? 0) > 0
      case 'MuscleAreas':
        return (answers.muscleAreas?.length ?? 0) > 0
      case 'Training':
        return !!answers.gymExperience
      case 'R1':
        return !!answers.runDistance
      case 'R2':
        return !!answers.raceBefore
      case 'R4':
        return !!answers.runDays
      case 'H1':
        return !!answers.hikeLevel
      case 'H2':
        return !!answers.hikeTarget
      case 'H3':
        return !!answers.altitudeBefore
      case 'H5':
        return !!pendingH5
      case 'Email':
        return !!(answers.email?.trim() || answers.phone?.trim())
      case 'L1':
        return !!answers.sleep
      case 'L2':
        return !!answers.water
      case 'L3':
        return !!answers.dailyActivity
      case 'L4':
        return !!answers.stress
      case 'L5':
        return !!answers.meals
      case 'L6':
        return !!answers.eatingOut
      case 'L7':
        return !!answers.trainWhere
      case 'L8':
        return !!answers.homeKit
      case 'L9':
        return !!answers.trainDays
      case 'L10':
        return !!answers.sessionLength
      case 'L14':
        return !!answers.liftComfort
      case 'L15':
        return !!answers.cardio
      case 'L11':
        return (answers.painAreas?.length ?? 0) > 0
      case 'L12':
        return !!answers.foodAvoid
      case 'L13':
        return (answers.stoppedBefore?.length ?? 0) > 0
      case 'Children':
        return !!answers.hasChildren
      case 'S1':
        return !!answers.withSomeone
      case 'S2':
        return !!answers.supportWho
      case 'S3':
        return !!answers.heardAbout
      case 'Building':
        return !!answers.energyWorkout
      case 'Building2':
        return !!answers.energyWhen
      case 'Building3':
        return !!answers.energyDays
      case 'Building4':
        // The last bars must finish first so the calculation is actually seen.
        return buildingDone
      case 'Photo':
      case 'Target':
        return true
      case 'R3':
      case 'H4':
        return true
      case 'Checkout': {
        const phoneOk = !!(answers.name?.trim() && (answers.phone || draft.identity?.phone || '').trim())
        if (!phoneOk) return false
        if (payMethod === 'card' || payMethod === 'airtel') {
          const email = (answers.email || draft.identity?.email || user?.email || '').trim()
          return email.includes('@')
        }
        return true
      }
      case 'Offer':
        return !!match && !offerBatchFull
      case 'Success':
        return true
      case 'MpesaWaiting':
      case 'Failed':
        return false
      default:
        return true
    }
  }

  const sex = answers.sex ?? 'women'

  const body = (() => {
    switch (stepId) {
      case 'Main':
        return (
          <MainStart
            title={title}
            subtitle="Answer a few questions and we show you the program, and the dates you can reach your goal. It takes about four minutes."
            ctaLabel="See which program fits you"
            onContinue={() => void continueFrom()}
          />
        )
      case 'Progress':
        return (
          <ProgressShapeChoices
            value={answers.progressShape}
            onPick={(v) => setAnswers({ progressShape: v })}
          />
        )
      case 'Truth':
        return <TruthReply title={title} />
      case 'PathShape':
      case 'NameMsg':
      case 'Reply':
      case 'MsgFlex':
      case 'MsgGood':
      case 'MsgCircle':
      case 'EmailBack':
        return <FinderMessage content={getMessageInterstitial(stepId, answers)} />
      case 'Testimonial':
      case 'Testimonial2':
        return <FinderTestimonial content={getTestimonialInterstitial(stepId, answers, bodyImages)} />
      case 'Goal':
        return <ChoiceList options={GOAL_OPTIONS} value={answers.goal} onPick={(v) => setAnswers({ goal: v as FinderAnswers['goal'] })} />
      case 'Race':
        return <ChoiceList options={RACE_OPTIONS} value={answers.raceDistance} onPick={(v) => setAnswers({ raceDistance: v as FinderAnswers['raceDistance'] })} />
      case 'Version':
        return <ChoiceList options={VERSION_OPTIONS} value={answers.sex} onPick={(v) => setAnswers({ sex: v as FinderAnswers['sex'] })} />
      case 'Age':
        return <ChoiceList options={AGE_OPTIONS} value={answers.age} onPick={(v) => setAnswers({ age: v as FinderAnswers['age'] })} />
      case 'Height':
        return (
          <FinderLengthField
            valueCm={answers.heightCm}
            onChangeCm={(heightCm) => setAnswers({ heightCm })}
          />
        )
      case 'Weight':
        return (
          <FinderMassField
            valueKg={answers.weightKg}
            onChangeKg={(weightKg) => setAnswers({ weightKg })}
          />
        )
      case 'Name':
        return (
          <div className="w-full text-left flex flex-col gap-2">
            <label className="text-[13px] text-fog" htmlFor="finder-name">
              First name
            </label>
            <input
              id="finder-name"
              type="text"
              maxLength={40}
              placeholder="Amina"
              value={answers.name ?? ''}
              onChange={(e) => setAnswers({ name: e.target.value })}
              className={inputClass}
            />
          </div>
        )
      case 'Photo':
        return (
          <PhotoCarousel
            key="photo-now"
            sex={sex}
            images={bodyImages}
            value={answers.bodyPhoto}
            onChange={(bodyPhoto) => setAnswers({ bodyPhoto })}
          />
        )
      case 'Target':
        return (
          <PhotoCarousel
            key="photo-target"
            sex={sex}
            images={bodyImages}
            value={answers.targetPhoto}
            startIndex={Math.min(5, (answers.bodyPhoto ?? 1) + 1)}
            onChange={(targetPhoto) => setAnswers({ targetPhoto })}
          />
        )
      case 'GoalWeight':
        return (
          <FinderMassField
            label="Goal weight"
            valueKg={answers.goalWeightKg}
            onChangeKg={(goalWeightKg) => setAnswers({ goalWeightKg })}
          />
        )
      case 'MuscleGoal':
        return <ChoiceList options={MUSCLE_ADD_OPTIONS} value={answers.muscleAddKg} onPick={(v) => setAnswers({ muscleAddKg: v as FinderAnswers['muscleAddKg'] })} />
      case 'FatAreas':
        return (
          <MultiChoiceList
            variant="grid"
            options={sex === 'men' ? FAT_AREA_OPTIONS_MEN : FAT_AREA_OPTIONS_WOMEN}
            values={answers.fatAreas ?? []}
            max={3}
            onChange={(fatAreas) => setAnswers({ fatAreas })}
          />
        )
      case 'MuscleAreas':
        return (
          <MultiChoiceList
            variant="grid"
            options={MUSCLE_AREA_OPTIONS}
            values={answers.muscleAreas ?? []}
            max={3}
            onChange={(muscleAreas) => setAnswers({ muscleAreas })}
          />
        )
      case 'Training':
        return <ChoiceList options={GYM_OPTIONS} value={answers.gymExperience} onPick={(v) => setAnswers({ gymExperience: v as FinderAnswers['gymExperience'] })} />
      case 'R1':
        return <ChoiceList options={RUN_DISTANCE_OPTIONS} value={answers.runDistance} onPick={(v) => setAnswers({ runDistance: v as FinderAnswers['runDistance'] })} />
      case 'R2':
        return <ChoiceList options={RACE_BEFORE_OPTIONS} value={answers.raceBefore} onPick={(v) => setAnswers({ raceBefore: v as FinderAnswers['raceBefore'] })} />
      case 'R3':
        return <DateOrSkip value={answers.raceDay} onChange={(raceDay) => setAnswers({ raceDay })} />
      case 'R4':
        return <ChoiceList options={RUN_DAYS_OPTIONS} value={answers.runDays} onPick={(v) => setAnswers({ runDays: v as FinderAnswers['runDays'] })} />
      case 'H1':
        return <ChoiceList options={HIKE_LEVEL_OPTIONS} value={answers.hikeLevel} onPick={(v) => setAnswers({ hikeLevel: v as FinderAnswers['hikeLevel'] })} />
      case 'H2':
        return <ChoiceList options={HIKE_TARGET_OPTIONS} value={answers.hikeTarget} onPick={(v) => setAnswers({ hikeTarget: v as FinderAnswers['hikeTarget'] })} />
      case 'H3':
        return <ChoiceList options={YES_NO} value={answers.altitudeBefore} onPick={(v) => setAnswers({ altitudeBefore: v as FinderAnswers['altitudeBefore'] })} />
      case 'H4':
        return <DateOrSkip value={answers.tripDate} onChange={(tripDate) => setAnswers({ tripDate })} />
      case 'H5':
        return <ChoiceList options={H5_OPTIONS} value={pendingH5} onPick={setPendingH5} />
      case 'Email':
        return (
          <div className="space-y-3 w-full text-left">
            <div className="flex flex-col gap-2">
              <label className="text-[13px] text-fog" htmlFor="finder-email">
                Email
              </label>
              <input
                id="finder-email"
                type="email"
                placeholder="Enter your email"
                value={answers.email ?? ''}
                onChange={(e) => setAnswers({ email: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-[13px] text-fog" htmlFor="finder-phone">
                Phone
              </label>
              <input
                id="finder-phone"
                type="tel"
                placeholder="07XX XXX XXX"
                value={answers.phone ?? ''}
                onChange={(e) => setAnswers({ phone: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        )
      case 'L1':
        return <ChoiceList options={SLEEP_OPTIONS} value={answers.sleep} onPick={(v) => setAnswers({ sleep: v })} />
      case 'L2':
        return <ChoiceList options={WATER_OPTIONS} value={answers.water} onPick={(v) => setAnswers({ water: v })} />
      case 'L3':
        return <ChoiceList options={ACTIVITY_OPTIONS} value={answers.dailyActivity} onPick={(v) => setAnswers({ dailyActivity: v })} />
      case 'L4':
        return <ChoiceList options={STRESS_OPTIONS} value={answers.stress} onPick={(v) => setAnswers({ stress: v })} />
      case 'L5':
        return <ChoiceList options={MEALS_OPTIONS} value={answers.meals} onPick={(v) => setAnswers({ meals: v })} />
      case 'L6':
        return <ChoiceList options={EATING_OUT_OPTIONS} value={answers.eatingOut} onPick={(v) => setAnswers({ eatingOut: v })} />
      case 'L7':
        return <ChoiceList options={TRAIN_WHERE_OPTIONS} value={answers.trainWhere} onPick={(v) => setAnswers({ trainWhere: v as FinderAnswers['trainWhere'] })} />
      case 'L8':
        return <ChoiceList options={HOME_KIT_OPTIONS} value={answers.homeKit} onPick={(v) => setAnswers({ homeKit: v })} />
      case 'L9':
        return <ChoiceList options={TRAIN_DAYS_OPTIONS} value={answers.trainDays} onPick={(v) => setAnswers({ trainDays: v })} />
      case 'L10':
        return <ChoiceList options={SESSION_OPTIONS} value={answers.sessionLength} onPick={(v) => setAnswers({ sessionLength: v })} />
      case 'L14':
        return <ChoiceList options={LIFT_OPTIONS} value={answers.liftComfort} onPick={(v) => setAnswers({ liftComfort: v })} />
      case 'L15':
        return <ChoiceList options={CARDIO_OPTIONS} value={answers.cardio} onPick={(v) => setAnswers({ cardio: v })} />
      case 'L11':
        return (
          <MultiChoiceList
            variant="checklist"
            options={PAIN_OPTIONS}
            values={answers.painAreas ?? []}
            max={2}
            onChange={(painAreas) => setAnswers({ painAreas })}
          />
        )
      case 'L12':
        return <ChoiceList options={FOOD_OPTIONS} value={answers.foodAvoid} onPick={(v) => setAnswers({ foodAvoid: v })} />
      case 'L13':
        return (
          <MultiChoiceList
            variant="checklist"
            options={STOPPED_OPTIONS}
            values={answers.stoppedBefore ?? []}
            max={2}
            onChange={(stoppedBefore) => setAnswers({ stoppedBefore })}
          />
        )
      case 'Children':
        return <ChoiceList options={YES_NO} value={answers.hasChildren} onPick={(v) => setAnswers({ hasChildren: v as FinderAnswers['hasChildren'] })} />
      case 'S1':
        return <ChoiceList options={WITH_SOMEONE_OPTIONS} value={answers.withSomeone} onPick={(v) => setAnswers({ withSomeone: v as FinderAnswers['withSomeone'] })} />
      case 'S2':
        return <ChoiceList options={SUPPORT_OPTIONS} value={answers.supportWho} onPick={(v) => setAnswers({ supportWho: v })} />
      case 'S3':
        return <ChoiceList options={HEARD_OPTIONS} value={answers.heardAbout} onPick={(v) => setAnswers({ heardAbout: v })} />
      case 'Building':
        return (
          <div className="relative w-full min-h-[520px] pb-64">
            <FinderBuildingProgress key="building" stepId="Building" programName={match?.program.name} />
            <FinderEnergySheet
              question={BUILDING_SHEET_QUESTIONS.Building}
              options={ENERGY_WORKOUT_OPTIONS}
              value={answers.energyWorkout}
              onPick={(v) => setAnswers({ energyWorkout: v })}
            />
          </div>
        )
      case 'Building2':
        return (
          <div className="relative w-full min-h-[520px] pb-64">
            <FinderBuildingProgress key="building" stepId="Building2" programName={match?.program.name} />
            <FinderEnergySheet
              question={BUILDING_SHEET_QUESTIONS.Building2}
              options={ENERGY_WHEN_OPTIONS}
              value={answers.energyWhen}
              onPick={(v) => setAnswers({ energyWhen: v })}
            />
          </div>
        )
      case 'Building3':
        return (
          <div className="relative w-full min-h-[520px] pb-64">
            <FinderBuildingProgress key="building" stepId="Building3" programName={match?.program.name} />
            <FinderEnergySheet
              question={BUILDING_SHEET_QUESTIONS.Building3}
              options={ENERGY_DAYS_OPTIONS}
              value={answers.energyDays}
              onPick={(v) => setAnswers({ energyDays: v })}
            />
          </div>
        )
      case 'Building4':
        return (
          <div className="w-full">
            <FinderBuildingProgress
              key="building"
              stepId="Building4"
              programName={match?.program.name}
              onComplete={() => setBuildingDone(true)}
            />
          </div>
        )
      case 'Chart':
        return <FinderChart goalWindow={goalWindow} />
      case 'Thanks':
        return (
          <div className="w-full space-y-3">
            {interstitial && <p className="m-0 text-[15px] text-fog leading-relaxed">{interstitial}</p>}
            <FinderThanksProgress />
          </div>
        )
      case 'Result':
        return <FinderResultTimeline slides={resolveResultSlides(sex, bodyImages)} goalWindow={goalWindow} />
      case 'Offer':
        return match ? (
          <FinderOffer
            program={match.program}
            elite={match.elite}
            name={answers.name}
            onBatchFullChange={onOfferBatchFullChange}
          />
        ) : null
      case 'Checkout':
        return match ? (
          <FinderCheckout
            program={match.program}
            name={answers.name || ''}
            phone={answers.phone || draft.identity?.phone || ''}
            email={answers.email || draft.identity?.email || ''}
            onNameChange={(value) => {
              setCheckoutSession(null)
              setAnswers({ name: value })
            }}
            onPhoneChange={(value) => {
              setCheckoutSession(null)
              setAnswers({ phone: value })
            }}
            onEmailChange={(value) => {
              setAnswers({ email: value })
            }}
            method={payMethod}
            onMethodChange={setPayMethod}
          />
        ) : null
      case 'MpesaWaiting':
        return checkoutSession ? (
          <FinderMpesaWaiting
            amount={checkoutSession.amount}
            phone={checkoutSession.phone}
            checkoutRequestId={checkoutSession.checkoutRequestId}
            onSuccess={() => go('Success')}
            onFailed={() => go('Failed')}
            onPromptMissing={() => go('Failed')}
          />
        ) : null
      case 'Success':
        return match && checkoutSession ? (
          <FinderPaySuccess
            program={match.program}
            amount={checkoutSession.amount}
            name={answers.name}
            onInvite={openInviteFromSuccess}
          />
        ) : match ? (
          <FinderPaySuccess
            program={match.program}
            amount={Number(match.program.page.price ?? 0)}
            name={answers.name}
            onInvite={openInviteFromSuccess}
          />
        ) : null
      case 'Failed':
        return (
          <FinderPayFailed
            onRetry={retryPayment}
            onChooseAnother={returnToCheckout}
            methodLabel={
              payMethod === 'card' ? 'card' : payMethod === 'airtel' ? 'Airtel Money' : 'M-PESA'
            }
          />
        )
      default:
        return interstitial ? (
          <p className="m-0 text-[15px] text-fog leading-relaxed">{interstitial}</p>
        ) : null
    }
  })()

  const meta = stepMeta(stepId)
  const chartChip = answers.name?.trim()
    ? `${answers.name.trim().toUpperCase()}'S GOAL`
    : meta.chip

  const payAmount = checkoutSession?.amount ?? Number(match?.program.page.price ?? 0)
  const messageCta = interstitialCta(stepId)
  const continueLabel =
    stepId === 'Main'
      ? 'See which program fits you'
      : stepId === 'Truth'
        ? 'Find my path'
        : messageCta
          ? messageCta
          : stepId === 'Building4'
            ? 'See my results'
            : stepId === 'Result'
              ? 'See my program'
              : stepId === 'Offer'
                ? offerBatchFull
                  ? 'This batch is full'
                  : 'Continue to payment'
                : stepId === 'Checkout'
                  ? busy
                    ? 'Sending…'
                    : `Pay ${payAmount ? formatKsh(payAmount) : ''}`.trim() || 'Pay'
                  : stepId === 'Success'
                    ? 'Open my program'
                    : stepId === 'Email'
                      ? busy
                        ? 'Saving…'
                        : 'See my results'
                      : 'Continue'

  const hideShellTitle =
    stepId === 'Main' ||
    stepId === 'Truth' ||
    isMessageStep(stepId) ||
    stepId === 'Testimonial' ||
    stepId === 'Testimonial2' ||
    stepId === 'Offer'
  // The first screen carries its own button on the hero image.
  const hideContinue = stepId === 'Main' || stepId === 'MpesaWaiting' || stepId === 'Failed'
  const highlightWord =
    stepId === 'Chart' || stepId === 'Result'
      ? goalWindow.earliestMonth
      : stepId === 'Checkout' || stepId === 'Success'
        ? answers.name?.trim() || undefined
        : meta.highlight

  const onBack =
    stepId === 'Main'
      ? () => navigate('/find-my-program')
      : stepId === 'Success'
        ? undefined
        : stepId === 'MpesaWaiting' || stepId === 'Failed'
          ? returnToCheckout
          : back

  return (
    <FinderShell
      stepId={stepId}
      title={title}
      subtitle={meta.subtitle}
      chip={stepId === 'Chart' ? chartChip : meta.chip}
      highlightWord={highlightWord}
      hideTitle={hideShellTitle}
      dark={stepId === 'Main'}
      onBack={onBack}
      onContinue={() => void continueFrom()}
      continueLabel={continueLabel}
      continueDisabled={!canContinue() || busy}
      hideContinue={hideContinue}
      continueHint={
        stepId === 'Checkout'
          ? payMethod === 'mpesa'
            ? 'We send an M-PESA prompt to your phone. Enter your PIN to finish.'
            : 'Secure payment. Your card and wallet details stay with Paystack.'
          : undefined
      }
    >
      {body}
      {error && stepId !== 'Failed' && <p className="m-0 text-[15px] text-red-600">{error}</p>}
    </FinderShell>
  )
}
