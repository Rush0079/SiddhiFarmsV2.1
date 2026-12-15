'use client'

import React, { useState } from 'react'
import { Instagram, Link2, Copy, Check, Plus, Trash2, Save, ExternalLink } from 'lucide-react'
import {
  MAX_INSTAGRAM_HIGHLIGHTS,
  buildInstagramBookingDeepLinks,
  normalizeInstagramHandle,
  buildInstagramProfileUrl,
} from '../../models/instagram.model'

export default function InstagramAdminPanel({
  showcase,
  setShowcase,
  saved = false,
  onSave,
}) {
  const [promoCode, setPromoCode] = useState('')
  const [copiedKey, setCopiedKey] = useState('')

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://siddhi-farms-v2-1.vercel.app'
  const deepLinks = buildInstagramBookingDeepLinks(origin, promoCode)

  const handle = normalizeInstagramHandle(showcase?.handle)
  const profileUrl = showcase?.profileUrl || buildInstagramProfileUrl(handle)
  const highlights = Array.isArray(showcase?.highlights) ? showcase.highlights : []

  function updateField(field, value) {
    setShowcase?.((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  function updateHighlight(index, field, value) {
    setShowcase?.((prev) => {
      const next = Array.isArray(prev?.highlights) ? [...prev.highlights] : []
      next[index] = { ...(next[index] || {}), [field]: value }
      return { ...prev, highlights: next }
    })
  }

  function addHighlight() {
    if (highlights.length >= MAX_INSTAGRAM_HIGHLIGHTS) return
    setShowcase?.((prev) => {
      const next = Array.isArray(prev?.highlights) ? [...prev.highlights] : []
      next.push({
        id: `highlight-${Date.now()}`,
        title: 'Weekend Memories at Siddhi Farms',
        category: 'Guest Reel',
        caption: 'Tag us in your weekend reel or story for a shoutout.',
        url: profileUrl,
        imageUrl: '/siddhi/page-14.jpg',
      })
      return { ...prev, highlights: next }
    })
  }

  function removeHighlight(index) {
    setShowcase?.((prev) => {
      const next = Array.isArray(prev?.highlights) ? [...prev.highlights] : []
      next.splice(index, 1)
      return { ...prev, highlights: next }
    })
  }

  async function copyText(key, text) {
    try {
      await navigator.clipboard?.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Instagram Integration &amp; Reels Showcase</p>
          <h2 className="mt-2 font-serif text-2xl text-[#173d35]">
            Official Page, Featured Reels &amp; Bio Booking Links
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm text-slate-500">
            Configure your Instagram handle, featured Reels shown on the landing page, and guest tagging copy displayed on Digital Water Park Passes and booking emails.
          </p>
        </div>
        <Instagram size={22} className="text-[#c56c3b]" />
      </div>

      {/* Bio & Story Sticker Deep Links Generator */}
      <div className="rounded-2xl border border-[#cde0d8] bg-[#f3f8f4] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link2 size={17} className="text-[#173d35]" />
            <h3 className="text-sm font-bold text-[#173d35]">
              Instagram Bio &amp; Story Booking Deep Links
            </h3>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#315d4c]">
            Optional Promo Code:
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="e.g. INSTA10"
              className="w-32 rounded-lg border border-[#cfdacc] bg-white px-2.5 py-1 text-xs font-mono uppercase text-[#173d35]"
            />
          </label>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Paste these in your Instagram Bio or Story link stickers so visitors land directly inside the booking form (with your promo code auto-applied).
        </p>
        <div className="mt-3 grid gap-2.5 md:grid-cols-2">
          {deepLinks.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#dfe7dc] bg-white px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#315d4c]">
                  {item.label}
                </p>
                <p className="truncate font-mono text-xs text-[#173d35]">{item.url}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText(item.key, item.url)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#173d35] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1f4e44] cursor-pointer"
              >
                {copiedKey === item.key ? <Check size={13} /> : <Copy size={13} />}
                {copiedKey === item.key ? 'Copied' : 'Copy'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Handle & Copy Configuration */}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-xs font-semibold text-slate-700">
          Instagram Handle
          <input
            type="text"
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
            value={showcase?.handle || ''}
            placeholder="siddhi_farm_resort"
            onChange={(e) => {
              const rawHandle = e.target.value
              updateField('handle', rawHandle)
              if (!rawHandle.includes('instagram.com')) {
                updateField('profileUrl', buildInstagramProfileUrl(rawHandle))
              }
            }}
          />
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
            Active URL:{' '}
            <a href={profileUrl} target="_blank" rel="noreferrer" className="font-medium text-[#315d4c] hover:underline inline-flex items-center gap-0.5">
              {profileUrl} <ExternalLink size={10} />
            </a>
          </span>
        </label>

        <label className="flex items-center gap-3 rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-4 py-3 text-xs font-semibold text-[#173d35] cursor-pointer">
          <input
            type="checkbox"
            checked={showcase?.enabled !== false}
            onChange={(e) => updateField('enabled', e.target.checked)}
            className="h-4 w-4 accent-[#173d35]"
          />
          <div>
            <p className="text-sm font-bold">Show Instagram Reels Section on Home Page</p>
            <p className="text-[11px] font-normal text-slate-500">
              Uncheck to hide the curated Instagram strip without deleting your saved Reels.
            </p>
          </div>
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Home Section Headline
          <input
            type="text"
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
            value={showcase?.headline || ''}
            onChange={(e) => updateField('headline', e.target.value)}
            placeholder="Moments at @siddhi_farm_resort"
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Pass &amp; Email Tag Prompt Title
          <input
            type="text"
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
            value={showcase?.tagPromptTitle || ''}
            onChange={(e) => updateField('tagPromptTitle', e.target.value)}
            placeholder="Share Your Visit & Tag Us"
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700 md:col-span-2">
          Home Section Subheading
          <input
            type="text"
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
            value={showcase?.subheading || ''}
            onChange={(e) => updateField('subheading', e.target.value)}
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700 md:col-span-2">
          Guest Check-in Tag Prompt (shown on Digital Passes &amp; Confirmation Emails)
          <input
            type="text"
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
            value={showcase?.tagPromptText || ''}
            onChange={(e) => updateField('tagPromptText', e.target.value)}
          />
        </label>
      </div>

      {/* Curated Reels / Highlights List */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
            Featured Reels &amp; Posts ({highlights.length}/{MAX_INSTAGRAM_HIGHLIGHTS})
          </p>
          <button
            type="button"
            onClick={addHighlight}
            disabled={highlights.length >= MAX_INSTAGRAM_HIGHLIGHTS}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#dfe7dc] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#173d35] hover:bg-[#f3f5ef] disabled:opacity-45 cursor-pointer"
          >
            <Plus size={14} /> Add Reel / Post
          </button>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          {highlights.map((item, idx) => (
            <div
              key={item.id || idx}
              className="rounded-xl border border-[#e5ebe1] bg-[#fbfcf9] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#173d35]">Highlight #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeHighlight(idx)}
                  className="rounded-full p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Remove highlight"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={item.title || ''}
                  onChange={(e) => updateHighlight(idx, 'title', e.target.value)}
                  placeholder="Card Title"
                  className="rounded-lg border border-[#dfe7dc] bg-white px-2.5 py-1.5 text-xs text-[#173d35]"
                />
                <input
                  type="text"
                  value={item.category || ''}
                  onChange={(e) => updateHighlight(idx, 'category', e.target.value)}
                  placeholder="Category (e.g. Water Park Reel)"
                  className="rounded-lg border border-[#dfe7dc] bg-white px-2.5 py-1.5 text-xs text-[#173d35]"
                />
              </div>
              <input
                type="url"
                value={item.url || ''}
                onChange={(e) => updateHighlight(idx, 'url', e.target.value)}
                placeholder="https://www.instagram.com/reel/..."
                className="w-full rounded-lg border border-[#dfe7dc] bg-white px-2.5 py-1.5 text-xs text-[#173d35]"
              />
              <input
                type="text"
                value={item.imageUrl || ''}
                onChange={(e) => updateHighlight(idx, 'imageUrl', e.target.value)}
                placeholder="Cover URL or /siddhi/page-14.jpg"
                className="w-full rounded-lg border border-[#dfe7dc] bg-white px-2.5 py-1.5 text-xs text-[#173d35]"
              />
              <input
                type="text"
                value={item.caption || ''}
                onChange={(e) => updateHighlight(idx, 'caption', e.target.value)}
                placeholder="Short caption shown on card"
                className="w-full rounded-lg border border-[#dfe7dc] bg-white px-2.5 py-1.5 text-xs text-[#173d35]"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={() => onSave?.(showcase)}
          className="button-primary flex items-center gap-1.5 cursor-pointer"
        >
          {saved ? (
            <>
              <Check size={15} /> Saved Instagram Showcase
            </>
          ) : (
            <>
              <Save size={15} /> Save Instagram Showcase
            </>
          )}
        </button>
      </div>
    </div>
  )
}
