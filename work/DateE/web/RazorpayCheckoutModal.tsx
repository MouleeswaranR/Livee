import { useState } from 'react'
import { CreditCard, ShieldCheck, Smartphone, X } from 'lucide-react'
import { economyRpc } from './session'

export type RazorpayOrderInit = {
  orderId: string
  skuId: string
  itemName: string
  amountInr: number
  amountPaise: number
  currency: 'INR'
  mode: 'razorpay_test_api' | 'razorpay_local_sandbox'
  keyId: string
}

type RzpWindow = Window & {
  Razorpay?: new (opts: Record<string, unknown>) => {
    open: () => void
    on: (evt: string, fn: (res: unknown) => void) => void
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if ((window as RzpWindow).Razorpay) return Promise.resolve(true)
  return new Promise(resolve => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.async = true
    s.onload = () => resolve(true)
    s.onerror = () => resolve(false)
    document.head.appendChild(s)
  })
}

export function RazorpayTestCheckout({
  order,
  onSuccess,
  onClose,
  onError
}: {
  order: RazorpayOrderInit
  onSuccess: (unlockedPlaces: string[], orderId: string) => void
  onClose: () => void
  onError: (msg: string) => void
}) {
  const [method, setMethod] = useState<'upi' | 'card' | 'netbanking'>('upi')
  const [busy, setBusy] = useState(false)

  async function runApiTestCheckout() {
    setBusy(true)
    const ok = await loadRazorpayScript()
    const Rzp = (window as RzpWindow).Razorpay
    if (!ok || !Rzp || !order.keyId.startsWith('rzp_test_')) {
      setBusy(false)
      onError('Razorpay test checkout.js could not load (check network or test key).')
      return
    }
    const inst = new Rzp({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'DateE (Test Mode)',
      description: order.itemName,
      order_id: order.orderId,
      theme: { color: '#b33154' },
      handler: (res: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string }) => {
        void (async () => {
          try {
            const done = await economyRpc<{ ok: boolean; unlockedPlaces?: string[]; order?: { id: string } }>({
              action: 'confirmRazorpayTestPayment',
              orderId: res.razorpay_order_id || order.orderId,
              paymentId: res.razorpay_payment_id || '',
              signature: res.razorpay_signature || ''
            })
            onSuccess(done.unlockedPlaces || [], done.order?.id || order.orderId)
          } catch (e) {
            onError((e as { message?: string })?.message || 'Payment verification failed.')
          } finally {
            setBusy(false)
          }
        })()
      },
      modal: {
        ondismiss: () => {
          setBusy(false)
          onClose()
        }
      }
    })
    inst.on('payment.failed', () => {
      setBusy(false)
      onError('Razorpay test payment failed. No money was charged.')
    })
    inst.open()
  }

  async function runLocalSandbox(outcome: 'pay' | 'fail') {
    if (outcome === 'fail') {
      onError('Simulated Razorpay test failure. No pass granted and nothing charged.')
      onClose()
      return
    }
    setBusy(true)
    try {
      const signed = await economyRpc<{ orderId: string; paymentId: string; signature: string }>({
        action: 'signRazorpayLocalTest',
        orderId: order.orderId
      })
      const done = await economyRpc<{ ok: boolean; unlockedPlaces?: string[]; order?: { id: string } }>({
        action: 'confirmRazorpayTestPayment',
        orderId: signed.orderId,
        paymentId: signed.paymentId,
        signature: signed.signature
      })
      onSuccess(done.unlockedPlaces || [], done.order?.id || order.orderId)
    } catch (e) {
      onError((e as { message?: string })?.message || 'Sandbox verification failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rzp-backdrop" role="dialog" aria-modal="true" aria-label="Razorpay Test Mode Checkout">
      <div className="rzp-sheet">
        <div className="rzp-head">
          <div>
            <span className="rzp-badge"><ShieldCheck size={13} /> Razorpay Test Mode · Zero Real Money</span>
            <h3>{order.itemName}</h3>
            <small>Order {order.orderId}</small>
          </div>
          <button type="button" className="rzp-x" aria-label="Close checkout" disabled={busy} onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="rzp-amount">
          <span>Amount (INR Test)</span>
          <strong>₹{order.amountInr}.00</strong>
        </div>

        {order.mode === 'razorpay_test_api' ? (
          <div className="rzp-body">
            <p>Connected to Razorpay Test API using key <code>{order.keyId}</code>. Only test payments are accepted.</p>
            <button type="button" className="rzp-pay" disabled={busy} onClick={runApiTestCheckout}>
              {busy ? 'Opening Razorpay Test…' : `Open Razorpay Test Checkout (₹${order.amountInr})`}
            </button>
          </div>
        ) : (
          <div className="rzp-body">
            <p className="rzp-note">
              Local HMAC-SHA256 sandbox active (no external key configured). Set <code>DATEE_RAZORPAY_KEY_ID=rzp_test_...</code> and secret on Nakama to use the live Razorpay Test API.
            </p>
            <div className="rzp-methods" role="radiogroup" aria-label="Test payment method">
              <button type="button" aria-pressed={method === 'upi'} onClick={() => setMethod('upi')}>
                <Smartphone size={16} /> UPI (Test)
              </button>
              <button type="button" aria-pressed={method === 'card'} onClick={() => setMethod('card')}>
                <CreditCard size={16} /> Card (Test)
              </button>
              <button type="button" aria-pressed={method === 'netbanking'} onClick={() => setMethod('netbanking')}>
                Netbanking (Test)
              </button>
            </div>
            <div className="rzp-actions">
              <button type="button" className="rzp-pay" disabled={busy} onClick={() => runLocalSandbox('pay')}>
                {busy ? 'Verifying HMAC signature…' : `Complete Test Payment (₹${order.amountInr})`}
              </button>
              <button type="button" className="rzp-fail" disabled={busy} onClick={() => runLocalSandbox('fail')}>
                Simulate failure
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
