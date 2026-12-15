'use client'

import React from 'react'
import { Star, Save, Check, ExternalLink } from 'lucide-react'

export default function GoogleReviewsAdminPanel({
  config,
  setConfig,
  saved = false,
  onSave,
}) {
  const safe = config || {}

  function updateField(field, value) {
    setConfig?.((prev) => ({
      ...(prev || {}),
      [field]: value,
    }))
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Google Business Profile &amp; Rating Card</p>
          <h2 className="mt-2 font-serif text-2xl text-[#173d35]">
            Homepage Google Reviews Showcase
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm text-slate-500">
            Displays your verified Google rating, visitor highlights, and direct review buttons so guests on the homepage can read reviews or rate Siddhi Farms in one tap.
          </p>
        </div>
        <Star size={22} className="text-[#f6bd50]" fill="currentColor" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-xs font-semibold text-slate-700">
          Google Star Rating (1.0 – 5.0)
          <input
            type="number"
            min="1"
            max="5"
            step="0.1"
            value={safe.rating ?? 4.9}
            onChange={(e) => updateField('rating', e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Total Google Reviews Count
          <input
            type="number"
            min="0"
            step="1"
            value={safe.reviewCount ?? 103}
            onChange={(e) => updateField('reviewCount', e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Write-a-Review URL (Google Maps / g.page link)
          <input
            type="url"
            value={safe.writeReviewUrl || ''}
            onChange={(e) => updateField('writeReviewUrl', e.target.value)}
            placeholder="https://maps.app.goo.gl/iBiKXi45sJ99vrV69 or https://g.page/r/.../review"
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
          />
          <span className="mt-1 block text-[11px] font-normal text-slate-500">
            Tip: You can paste your direct Google Business <code className="text-[#315d4c]">g.page/r/.../review</code> popup URL here anytime.
          </span>
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Read All Reviews Link (Google Search / Maps)
          <input
            type="url"
            value={safe.readReviewsUrl || ''}
            onChange={(e) => updateField('readReviewsUrl', e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Section Headline
          <input
            type="text"
            value={safe.headline || ''}
            onChange={(e) => updateField('headline', e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35]"
          />
        </label>

        <label className="flex items-center gap-3 rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-4 py-3 text-xs font-semibold text-[#173d35] cursor-pointer">
          <input
            type="checkbox"
            checked={safe.enabled !== false}
            onChange={(e) => updateField('enabled', e.target.checked)}
            className="h-4 w-4 accent-[#173d35]"
          />
          <div>
            <p className="text-sm font-bold">Show Google Reviews Section on Home Page</p>
            <p className="text-[11px] font-normal text-slate-500">
              Uncheck to temporarily hide the Google Reviews section from visitors.
            </p>
          </div>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {safe.writeReviewUrl && (
          <a
            href={safe.writeReviewUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#315d4c] hover:underline"
          >
            Test Google Review Link <ExternalLink size={12} />
          </a>
        )}
        <button
          type="button"
          onClick={() => onSave?.(safe)}
          className="button-primary ml-auto flex items-center gap-1.5 cursor-pointer"
        >
          {saved ? (
            <>
              <Check size={15} /> Saved Google Reviews
            </>
          ) : (
            <>
              <Save size={15} /> Save Google Reviews Settings
            </>
          )}
        </button>
      </div>
    </div>
  )
}
