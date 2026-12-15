'use client'

import React from 'react'
import { motion } from 'framer-motion'
import { Instagram, ArrowUpRight, Play, Sparkles } from 'lucide-react'
import { normalizeInstagramShowcase } from '../../models/instagram.model'
import styles from './instagram-showcase.module.css'

export default function InstagramShowcase({ showcase, img }) {
  const normalized = normalizeInstagramShowcase(showcase)
  if (!normalized.enabled) return null

  const highlights = normalized.highlights || []

  return (
    <section id="instagram" className={styles.showcaseSection}>
      <div className="container">
        <div className={styles.showcaseShell}>
          {/* Header Row */}
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#d5b36a]/45 bg-[#fcfbf7] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#173d35]">
                <Instagram size={13} className="text-[#c56c3b]" />
                @{normalized.handle}
              </div>
              <h2 className="mt-3 font-serif text-3xl sm:text-4xl font-bold text-[#173d35]">
                {normalized.headline}
              </h2>
              <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600">
                {normalized.subheading}
              </p>
            </div>

            <motion.a
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              href={normalized.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-[#173d35] px-5 py-3 text-xs sm:text-sm font-semibold text-white shadow-md transition hover:bg-[#1f4e44]"
            >
              <Instagram size={16} className="text-[#d5b36a]" />
              Follow @{normalized.handle}
              <ArrowUpRight size={15} />
            </motion.a>
          </div>

          {/* Curated Reels & Moments Grid */}
          {highlights.length > 0 && (
            <div className={`${styles.reelsGrid} mt-9`}>
              {highlights.map((item, idx) => {
                const resolvedImage =
                  typeof img === 'function' && !String(item.imageUrl || '').startsWith('http') && !String(item.imageUrl || '').startsWith('/')
                    ? img(item.imageUrl)
                    : item.imageUrl || '/siddhi/page-14.jpg'

                return (
                  <motion.a
                    key={item.id || idx}
                    href={item.url || normalized.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-40px' }}
                    transition={{ duration: 0.45, delay: idx * 0.06 }}
                    className={styles.reelCard}
                    aria-label={`${item.title} on Instagram`}
                  >
                    <img
                      src={resolvedImage}
                      alt={`${item.title} — @${normalized.handle}`}
                      loading="lazy"
                      className={styles.reelMedia}
                      onError={(e) => {
                        e.currentTarget.src = '/siddhi/page-14.jpg'
                      }}
                    />
                    <div className={styles.reelScrim} />

                    {/* Top Meta Badges */}
                    <div className="relative z-10 flex items-center justify-between gap-2 p-4">
                      <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#173d35] backdrop-blur-xs">
                        {item.category}
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#173d35]/80 text-[#d5b36a] backdrop-blur-xs">
                        <Play size={13} fill="currentColor" />
                      </span>
                    </div>

                    {/* Bottom Story Caption */}
                    <div className="relative z-10 mt-auto p-4">
                      <p className="font-serif text-lg font-semibold leading-snug text-white">
                        {item.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/80">
                        {item.caption}
                      </p>
                      <span className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#d5b36a]">
                        View on Instagram <ArrowUpRight size={13} />
                      </span>
                    </div>
                  </motion.a>
                )
              })}
            </div>
          )}

          {/* Guest Tagging Prompt Footer */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e3ebe0] bg-[#fbfdf9] px-5 py-4">
            <div className="flex items-start gap-3">
              <Sparkles size={18} className="mt-0.5 shrink-0 text-[#c56c3b]" />
              <div>
                <p className="text-sm font-bold text-[#173d35]">{normalized.tagPromptTitle}</p>
                <p className="mt-0.5 text-xs text-slate-600">{normalized.tagPromptText}</p>
              </div>
            </div>
            <a
              href={normalized.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#173d35]/20 bg-white px-4 py-2 text-xs font-semibold text-[#173d35] transition hover:bg-[#e3eee1]"
            >
              <Instagram size={14} className="text-[#c56c3b]" />
              Open @{normalized.handle}
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
