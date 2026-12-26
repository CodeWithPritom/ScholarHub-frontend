import { initializePaddle } from '@paddle/paddle-js'
import { BASE_URL } from './api'
import { supabase } from '../supabaseClient'

// Display reference prices matching the Paddle catalog (never secrets)
export const USD_PRICES = {
  starter_1_month: 1.99,
  starter_3_months: 4.99,
  starter_6_months: 8.99,
  starter_1_year: 14.99,
  pro_1_month: 4.99,
  pro_3_months: 12.99,
  pro_6_months: 23.99,
  pro_1_year: 39.99,
  lab_annual: 499.00,
}

let runtimeConfigPromise = null
let paddleInstancePromise = null
let activeEventHandler = null

/**
 * Fetches public Paddle runtime config (environment, client_token, price_map) from backend.
 * Falls back ONLY to Vite env vars — ZERO hardcoded tokens or sandbox price IDs.
 */
export async function fetchPaddleRuntimeConfig() {
  if (!runtimeConfigPromise) {
    runtimeConfigPromise = (async () => {
      let backendCfg = null
      try {
        const res = await fetch(`${BASE_URL}/api/payment/config`)
        if (res.ok) {
          const data = await res.json()
          if (data?.paddle) {
            backendCfg = data.paddle
          }
        }
      } catch {
        // Fallback strictly to Vite env vars if backend config endpoint is temporarily unreachable
      }

      const envToken = (import.meta.env.VITE_PADDLE_CLIENT_TOKEN || '').trim()
      const envMode = (import.meta.env.VITE_PADDLE_ENV || '').trim().toLowerCase()
      const token = (backendCfg?.client_token || envToken || '').trim()
      const environment = (backendCfg?.environment || envMode || 'sandbox').trim().toLowerCase()
      const priceMap = backendCfg?.price_map || {}

      return {
        token,
        environment: environment === 'live' || environment === 'production' ? 'production' : 'sandbox',
        priceMap,
      }
    })().catch((err) => {
      runtimeConfigPromise = null
      throw err
    })
  }
  return runtimeConfigPromise
}

export async function getPaddleInstance() {
  if (!paddleInstancePromise) {
    paddleInstancePromise = (async () => {
      const cfg = await fetchPaddleRuntimeConfig()
      if (!cfg.token) {
        throw new Error('Paddle checkout is not configured yet. Please use another payment method or try later.')
      }
      return initializePaddle({
        token: cfg.token,
        environment: cfg.environment,
        eventCallback: (event) => {
          if (typeof activeEventHandler === 'function') {
            activeEventHandler(event)
          }
        },
      })
    })().catch((err) => {
      console.error('[PADDLE INIT ERROR]', err)
      paddleInstancePromise = null
      throw err
    })
  }
  return paddleInstancePromise
}

/**
 * Opens Paddle Overlay Checkout.
 * - Requires an authenticated user (never opens an unmapped checkout with user_id="").
 * - Creates a server-verified transaction via POST /api/payment/create-transaction.
 * - Registers eventCallback BEFORE calling paddle.Checkout.open(...) so events are never missed.
 * - Omits successUrl redirect so overlay completion verifies cleanly in-page.
 */
export async function openPaddleCheckout({
  tier = 'pro',
  duration = '1_month',
  couponCode = '',
  user = null,
  onSuccess = () => {},
  onClose = () => {},
  onError = () => {},
}) {
  try {
    if (!user?.id) {
      throw new Error('Please sign in or create a free account before starting Paddle checkout.')
    }

    const paddle = await getPaddleInstance()
    if (!paddle) {
      throw new Error('Paddle failed to initialize.')
    }

    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) {
      throw new Error('Your session expired. Please sign in again before starting checkout.')
    }

    const res = await fetch(`${BASE_URL}/api/payment/create-transaction`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        plan: tier,
        duration: duration,
        coupon_code: couponCode || null,
        user_email: user.email || '',
        user_id: user.id,
      }),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.transaction_id) {
      throw new Error(data?.detail || 'Could not initialize secure Paddle transaction.')
    }

    // Register callback BEFORE opening checkout overlay so completion events are never dropped
    const handler = (event) => {
      if (event?.name === 'checkout.completed') {
        const txId = event.data?.transaction_id || event.data?.id
        if (onSuccess) {
          onSuccess({
            transactionId: txId,
            tier,
            duration,
            data: event.data,
          })
        }
      } else if (event?.name === 'checkout.closed') {
        if (onClose) onClose()
      } else if (event?.name === 'checkout.error') {
        if (onError) onError(new Error(event.data?.detail || 'Paddle checkout encountered an error.'))
      }
    }

    activeEventHandler = handler
    if (typeof paddle.Update === 'function') {
      try {
        paddle.Update({ eventCallback: handler })
      } catch {
        // Initial eventCallback proxy still invokes activeEventHandler
      }
    }

    paddle.Checkout.open({
      transactionId: data.transaction_id,
      settings: {
        displayMode: 'overlay',
        theme: 'light',
        locale: 'en',
        variant: 'one-page',
      },
    })

    return true
  } catch (err) {
    console.error('[PADDLE CHECKOUT ERROR]', err)
    if (onError) onError(err)
    throw err
  }
}
