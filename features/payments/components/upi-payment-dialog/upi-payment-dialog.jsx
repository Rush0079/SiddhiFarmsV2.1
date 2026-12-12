'use client'

import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, ChevronDown, ChevronUp, Copy, Loader2, QrCode, RefreshCw, Smartphone } from 'lucide-react'
import { UpiDialogDefaults } from './upi-payment-dialog.model'
import { buildUpiDeepLink, hasUpiPaymentOption, PaymentClaimStatus } from '../../models/payment.model'
import { PaymentService } from '../../services/payment.service'
import { isWaterParkBooking } from '@/features/waterpark-pass/models/waterpark-pass.model'
import styles from './upi-payment-dialog.module.css'

export default function UpiPaymentDialog({ booking, initialConfig = null, defaultOpen = true }) {
  const [config, setConfig] = useState(() => (hasUpiPaymentOption(initialConfig) ? initialConfig : null))
  const [loadingConfig, setLoadingConfig] = useState(() => !hasUpiPaymentOption(initialConfig))
  const [configError, setConfigError] = useState(false)
  const [open, setOpen] = useState(Boolean(defaultOpen))
  const [reference, setReference] = useState('')
  const [state, setState] = useState(PaymentClaimStatus.IDLE)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [qrImageFailed, setQrImageFailed] = useState(false)
  const [generatedQrUrl, setGeneratedQrUrl] = useState('')

  useEffect(() => {
    if (hasUpiPaymentOption(initialConfig)) {
      setConfig(initialConfig)
      setLoadingConfig(false)
      setConfigError(false)
    }
  }, [initialConfig])

  const loadConfig = useCallback(async () => {
    setConfigError(false)
    if (!config) setLoadingConfig(true)
    const res = await PaymentService.getConfig()
    if (res.success && res.config) {
      setConfig(res.config)
      setQrImageFailed(false)
      setConfigError(false)
    } else if (!config) {
      setConfigError(true)
    }
    setLoadingConfig(false)
  }, [config])

  useEffect(() => {
    let active = true
    PaymentService.getConfig()
      .then((res) => {
        if (!active) return
        if (res.success && res.config) {
          setConfig(res.config)
          setQrImageFailed(false)
          setConfigError(false)
        } else if (!hasUpiPaymentOption(initialConfig)) {
          setConfigError(true)
        }
        setLoadingConfig(false)
      })
      .catch(() => {
        if (!active) return
        if (!hasUpiPaymentOption(initialConfig)) setConfigError(true)
        setLoadingConfig(false)
      })
    return () => {
      active = false
    }
  }, [initialConfig])

  const amount = Number(booking?.amount) || 0
  const upiLink = buildUpiDeepLink({
    upiId: config?.upiId,
    upiName: config?.upiName,
    amount,
    bookingId: booking?.id,
  })

  useEffect(() => {
    let cancelled = false
    if (!upiLink) {
      setGeneratedQrUrl('')
      return undefined
    }
    QRCode.toDataURL(upiLink, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#173d35', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setGeneratedQrUrl(url)
      })
      .catch(() => {
        if (!cancelled) setGeneratedQrUrl('')
      })
    return () => {
      cancelled = true
    }
  }, [upiLink])

  async function claim() {
    setState(PaymentClaimStatus.SENDING)
    setError('')
    const res = await PaymentService.claimUpiPayment({
      bookingId: booking.id,
      reference,
    })

    if (!res.success) {
      setError(res.error || 'Could not record your payment')
      setState(PaymentClaimStatus.ERROR)
      return
    }
    setState(PaymentClaimStatus.DONE)
  }

  if (state === PaymentClaimStatus.DONE) {
    const isWaterPark = isWaterParkBooking(booking)
    return (
      <div className="mt-4 rounded-xl bg-[#e5efe4] p-4 text-sm text-[#173d35]">
        <p className="font-medium"><Check size={15} className="mr-1 inline" /> {UpiDialogDefaults.SUCCESS_TITLE}</p>
        <p className="mt-1 text-xs text-slate-600">
          Our team will verify the UPI payment for booking <strong>{booking?.id}</strong> and confirm it shortly.
        </p>
        {isWaterPark && (
          <p className="mt-2 rounded-lg bg-white/80 px-3 py-2 text-xs font-medium text-[#173d35]">
            {UpiDialogDefaults.WATER_PARK_PASS_NOTE}
          </p>
        )}
      </div>
    )
  }

  if (loadingConfig && !config) {
    return (
      <div className={styles.upiWrapper}>
        <div className={styles.upiDivider}>{UpiDialogDefaults.DIVIDER_TEXT}</div>
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe7dc] bg-[#f7f9f4] px-4 py-3 text-xs text-slate-500">
          <Loader2 size={14} className="animate-spin text-[#315d4c]" />
          <span>{UpiDialogDefaults.LOADING_TEXT}</span>
        </div>
      </div>
    )
  }

  if (configError && !hasUpiPaymentOption(config)) {
    return (
      <div className={styles.upiWrapper}>
        <div className={styles.upiDivider}>{UpiDialogDefaults.DIVIDER_TEXT}</div>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>{UpiDialogDefaults.LOAD_ERROR_TEXT}</span>
          <button
            type="button"
            onClick={loadConfig}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-[#173d35] border border-amber-300 hover:bg-amber-100"
          >
            <RefreshCw size={12} /> {UpiDialogDefaults.RETRY_BUTTON_TEXT}
          </button>
        </div>
      </div>
    )
  }

  if (!hasUpiPaymentOption(config)) return null

  const activeQrSrc = (!qrImageFailed && config.qrUrl) ? config.qrUrl : generatedQrUrl

  return (
    <div className={styles.upiWrapper}>
      <div className={styles.upiDivider}>{UpiDialogDefaults.DIVIDER_TEXT}</div>
      <button
        type="button"
        className="button-outline w-full justify-between"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-2">
          <QrCode size={16} /> {UpiDialogDefaults.TOGGLE_BUTTON}
        </span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && (
        <div className={styles.upiDetailsCard}>
          {activeQrSrc && (
            <img
              src={activeQrSrc}
              alt="UPI payment QR code"
              className={styles.qrImage}
              onError={() => setQrImageFailed(true)}
            />
          )}
          {config.upiId && (
            <p className="mt-3 text-sm">
              UPI ID · <strong>{config.upiId}</strong>
              <button
                type="button"
                className="ml-2 rounded-full p-1 align-middle text-[#315d4c] hover:bg-[#e3eee1]"
                title="Copy UPI ID"
                onClick={() => {
                  navigator.clipboard?.writeText(config.upiId)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1500)
                }}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </button>
            </p>
          )}
          <p className="mt-2 text-xs text-slate-600">
            Scan &amp; pay <strong>₹{amount.toLocaleString('en-IN')}</strong> via GPay / PhonePe / Paytm and mention booking <strong>{booking?.id}</strong>.
          </p>
          {upiLink && (
            <a href={upiLink} className="button-primary mt-3 w-full sm:hidden">
              <Smartphone size={15} /> Open UPI app
            </a>
          )}
          <input
            className="mt-3 w-full text-sm"
            placeholder="UPI transaction ID / UTR (optional)"
            value={reference}
            onChange={e => setReference(e.target.value)}
          />
          <button
            type="button"
            className="button-gold mt-3 w-full"
            onClick={claim}
            disabled={state === PaymentClaimStatus.SENDING}
          >
            {state === PaymentClaimStatus.SENDING ? UpiDialogDefaults.RECORDING_BUTTON_TEXT : UpiDialogDefaults.CLAIM_BUTTON_TEXT}
          </button>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        </div>
      )}
    </div>
  )
}
