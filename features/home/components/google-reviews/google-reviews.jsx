'use client'

import React from 'react'
import { motion } from 'framer-motion'
import { ArrowUpRight, MapPin, MessageSquarePlus, Star } from 'lucide-react'
import { normalizeGoogleReviewsConfig } from './google-reviews.model'
import styles from './google-reviews.module.css'

function GoogleWordmarkBadge() {
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-extrabold shadow-xs">
      <span className="text-[#4285F4]">G</span>
    </span>
  )
}

export default function GoogleReviewsSection({ config }) {
  const data = normalizeGoogleReviewsConfig(config)
  if (!data.enabled) return null

  const stars = [1, 2, 3, 4, 5]

  return (
    <section id="reviews" className={styles.reviewsSection}>
      <div className="container">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="eyebrow">Verified Google Reviews</p>
            <h2 className="section-title mt-2">
              {data.headline}
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600">
              {data.subheading}
            </p>
          </div>
          <a
            href={data.writeReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#173d35] px-5 py-3 text-xs sm:text-sm font-semibold text-white shadow-md transition hover:bg-[#1f4e44]"
          >
            <MessageSquarePlus size={16} className="text-[#f6bd50]" />
            Write a Google Review
            <ArrowUpRight size={15} />
          </a>
        </div>

        <div className={`${styles.layoutGrid} mt-10`}>
          {/* Left Google Rating Summary Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5 }}
            className={styles.summaryCard}
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <GoogleWordmarkBadge />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#d5b36a]">
                      Google Maps Rating
                    </p>
                    <p className="text-sm font-semibold text-white">{data.businessName}</p>
                  </div>
                </div>
              </div>

              <div className="mt-7 flex items-baseline gap-3">
                <span className="font-serif text-6xl font-bold leading-none text-white">
                  {data.rating.toFixed(1)}
                </span>
                <div>
                  <div className="flex items-center gap-1 text-[#f6bd50]">
                    {stars.map((s) => (
                      <Star key={s} size={17} fill="currentColor" />
                    ))}
                  </div>
                  <p className="mt-1 text-xs font-medium text-white/80">
                    Based on <strong className="text-white">{data.reviewCount} Google reviews</strong>
                  </p>
                </div>
              </div>

              <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-white/75">
                <MapPin size={13} className="text-[#d5b36a]" />
                {data.locationLine}
              </p>
            </div>

            <div className="mt-8 space-y-2.5 pt-6 border-t border-white/15">
              <a
                href={data.writeReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f6bd50] px-4 py-3 text-sm font-bold text-[#173d35] shadow-md transition hover:bg-[#ffd075]"
              >
                <Star size={16} fill="currentColor" />
                Rate Us &amp; Write a Google Review
                <ArrowUpRight size={16} />
              </a>
              <a
                href={data.readReviewsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Read All {data.reviewCount} Reviews on Google Search
                <ArrowUpRight size={14} />
              </a>
            </div>
          </motion.div>

          {/* Right: What Visitors Love Summary + Direct Review Tip */}
          <div className="flex flex-col justify-between gap-4">
            <div className="grid gap-3.5">
              {data.highlights.map((item, idx) => (
                <motion.div
                  key={item.id || idx}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.4, delay: idx * 0.08 }}
                  className={styles.highlightCard}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex text-[#f6bd50]">
                        {stars.map((s) => (
                          <Star key={s} size={13} fill="currentColor" />
                        ))}
                      </div>
                      <h3 className="font-serif text-lg font-bold text-[#173d35]">{item.title}</h3>
                    </div>
                    <span className="rounded-full bg-[#e3eee1] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#315d4c]">
                      {item.badge}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    “{item.quote}”
                  </p>
                </motion.div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dfe7dc] bg-[#f3f8f4] px-5 py-4">
              <div>
                <p className="text-sm font-bold text-[#173d35]">Visited Siddhi Farms recently?</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Your review helps future guests find us on Google Maps and takes under 15 seconds.
                </p>
              </div>
              <a
                href={data.writeReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#173d35] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1f4e44]"
              >
                Post Review Now <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
