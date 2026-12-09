import { useEffect, useState } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { getEquipmentHireById } from '../api/equipment'
import { pollPaymentStatus } from '../api/payments'
import { AlertCircle, CheckCircle, Clock, Package } from 'lucide-react'
import { pageRoot, cardSurface, inputField } from '../utils/themeClasses'
import { MPESA_PHONE_ERROR, MPESA_PHONE_PLACEHOLDER, toKenyanMsisdn } from '../utils/phone'
import { trackMetaPurchase } from '../utils/metaPixel'
import GuestSignupCard from '../components/guest/GuestSignupCard'
import { readConfirmationContact, saveConfirmationContact } from '../utils/authPrefill'

export default function HireConfirmation() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state || {}) as {
    equipmentName?: string
    hireDate?: string
    returnDate?: string
    totalPrice?: number
    phone?: string
    checkoutRequestId?: string
  }
  const stored = readConfirmationContact(id)
  const initialPhone = state.phone || stored.phone || ''
  const [phone, setPhone] = useState(initialPhone)
  const [phonePrompt, setPhonePrompt] = useState(!initialPhone)
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'paid'>('pending')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hire, setHire] = useState<any>(null)

  const fetchHire = async (verifyPhone: string) => {
    if (!id) return null
    const data = await getEquipmentHireById(id, verifyPhone)
    setHire(data)
    if (data.payment_status === 'paid') setPaymentStatus('paid')
    return data
  }

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    if (phonePrompt) {
      setLoading(false)
      return
    }

    const load = async () => {
      try {
        setLoading(true)
        setError('')
        const data = await fetchHire(phone)
        const checkoutRef = data?.checkout_request_id || state.checkoutRequestId
        if (checkoutRef && data?.payment_status !== 'paid') {
          try {
            await pollPaymentStatus(checkoutRef)
            setPaymentStatus('paid')
            await fetchHire(phone)
          } catch {
            /* polling timeout */
          }
        }
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to load hire details')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, phone, phonePrompt])

  useEffect(() => {
    const reference = hire?.checkout_request_id || state.checkoutRequestId
    if (paymentStatus !== 'paid' || !hire || !reference) return
    const total = Number(hire.total_cost ?? state.totalPrice)
    trackMetaPurchase(reference, total, [{ id: `hire_${hire.id}`, quantity: 1, item_price: total }])
  }, [paymentStatus, hire, state.checkoutRequestId, state.totalPrice])

  const handlePhoneVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    const normalized = toKenyanMsisdn(phone)
    if (!normalized) {
      setError(MPESA_PHONE_ERROR)
      return
    }
    try {
      setLoading(true)
      setError('')
      setPhone(normalized)
      saveConfirmationContact(id, { phone: normalized })
      await fetchHire(normalized)
      setPhonePrompt(false)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not verify hire record')
    } finally {
      setLoading(false)
    }
  }

  const display = hire || state

  if (phonePrompt) {
    return (
      <div className={`${pageRoot} py-16 px-6`}>
        <div className={`max-w-md mx-auto p-8 ${cardSurface}`}>
          <h1 className="font-bebas text-4xl mb-2">HIRE <span className="text-accent light:text-accent-light">CONFIRMATION</span></h1>
          <p className="text-fog light:text-fog-light text-sm mb-6">Enter the phone number used at checkout to view your hire.</p>
          {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
          <form onSubmit={handlePhoneVerify} className="space-y-4">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\s+/g, ''))}
              placeholder={MPESA_PHONE_PLACEHOLDER}
              className={`w-full px-4 py-3 ${inputField}`}
            />
            <button type="submit" className="w-full bg-cta text-cta-ink py-3 font-barlow-condensed font-black text-sm tracking-widest uppercase clip-angled hover:bg-cta/90">
              View Hire
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className={`${pageRoot} py-12 px-6`}>
      <div className="max-w-2xl mx-auto">
        {error && (
          <div className="flex items-start gap-2.5 bg-red-500/10 border border-red-500/20 border-l-4 border-l-red-500 px-4 py-3.5 mb-6 text-sm text-red-400 light:text-red-600">
            <AlertCircle size={16} className="flex-shrink-0 mt-0.25" />
            <span>{error}</span>
          </div>
        )}

        <div className={`p-6 mb-6 border-l-4 ${paymentStatus === 'paid' ? 'bg-green-500/10 border-green-500' : 'bg-accent/10 light:bg-accent-light/10 border-accent light:border-accent-light'}`}>
          <div className="flex items-center gap-3 mb-2">
            {loading ? (
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-accent light:border-accent-light" />
            ) : paymentStatus === 'paid' ? (
              <CheckCircle className="w-6 h-6 text-green-400 light:text-green-600" />
            ) : (
              <Clock className="w-6 h-6 text-accent light:text-accent-light" />
            )}
            <h1 className="font-bebas text-3xl">
              {loading ? 'Confirming…' : paymentStatus === 'paid' ? 'Hire Confirmed!' : 'Payment Pending'}
            </h1>
          </div>
          <p className="text-fog light:text-fog-light text-sm">
            {paymentStatus === 'paid'
              ? 'Your equipment hire is confirmed. Collect at our location on the hire date.'
              : 'Complete M-Pesa payment on your phone to confirm the hire.'}
          </p>
        </div>

        <div className={`p-6 mb-6 space-y-3 ${cardSurface}`}>
          <div className="flex items-center gap-2 text-accent light:text-accent-light mb-4">
            <Package size={18} />
            <h2 className="font-barlow-condensed font-bold tracking-widest uppercase">Hire Details</h2>
          </div>
          {(display.equipment_name || display.equipmentName) && (
            <p><span className="text-fog light:text-fog-light">Equipment: </span>{display.equipment_name || display.equipmentName}</p>
          )}
          {(display.hire_date || display.hireDate) && (
            <p><span className="text-fog light:text-fog-light">Hire date: </span>{new Date(display.hire_date || display.hireDate).toLocaleDateString()}</p>
          )}
          {(display.return_date || display.returnDate) && (
            <p><span className="text-fog light:text-fog-light">Return date: </span>{new Date(display.return_date || display.returnDate).toLocaleDateString()}</p>
          )}
          {(display.total_cost != null || display.totalPrice != null) && (
            <p><span className="text-fog light:text-fog-light">Total: </span>KES {Number(display.total_cost ?? display.totalPrice).toLocaleString()}</p>
          )}
          {phone && <p><span className="text-fog light:text-fog-light">Phone: </span>{phone}</p>}
        </div>

        {paymentStatus === 'paid' && !loading && <GuestSignupCard kind="hire" phone={phone} />}

        <div className="flex gap-3">
          <button onClick={() => navigate('/equipment')} className="flex-1 bg-cta text-cta-ink py-3 clip-angled font-barlow-condensed font-black text-sm tracking-widest uppercase hover:bg-cta/90">
            Back to Equipment
          </button>
          {paymentStatus === 'pending' && !loading && (
            <button onClick={() => window.location.reload()} className="flex-1 bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 py-3 font-barlow-condensed font-bold text-sm hover:border-accent light:hover:border-accent-light">
              Refresh
            </button>
          )}
        </div>

        {paymentStatus === 'pending' && !loading && (
          <div className="mt-6 flex gap-3 bg-red-500/10 border border-red-500/20 p-4 text-sm">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <p className="text-red-300 light:text-red-700">Payment not confirmed yet. Check your phone for the M-Pesa prompt.</p>
          </div>
        )}
      </div>
    </div>
  )
}
