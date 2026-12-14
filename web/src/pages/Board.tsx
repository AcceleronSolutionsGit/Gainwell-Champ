/**
 * /board — login-free plant kiosk (FR-18).
 * IST clock header, up to 100 newest recognitions paginated into a 15-second
 * slideshow, auto-refresh every 20 s, a gentle highlight that rotates card to
 * card, and a WhatsApp call-to-action footer. Honours ?site= and (when the
 * server has BOARD_TOKEN set) passes ?token= straight through to the API.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useApi, useNow } from '../hooks'
import { formatIstClock, timeAgo } from '../format'
import type { FeedItem } from '../types'

const REFRESH_MS = 20_000
const SLIDE_MS = 15_000
const HIGHLIGHT_MS = 5_000
const FETCH_LIMIT = 100
const PAGE_SIZE = 12

export default function Board(): React.ReactElement {
  const [params] = useSearchParams()
  const site = params.get('site') ?? undefined
  const token = params.get('token') ?? undefined

  const feed = useApi(
    () => api.boardFeed({ site, token, limit: FETCH_LIMIT }),
    [site, token],
    { pollMs: REFRESH_MS },
  )
  const now = useNow(1000)

  const items = useMemo(() => feed.data ?? [], [feed.data])
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const [page, setPage] = useState(0)
  const [paused, setPaused] = useState(false)

  // Clamp current page if item count shrinks after a poll.
  useEffect(() => {
    setPage((p) => (p >= totalPages ? 0 : p))
  }, [totalPages])

  // Slideshow: advance to the next page every 15 seconds.
  useEffect(() => {
    if (paused || totalPages <= 1) return
    const t = window.setTimeout(() => {
      setPage((p) => (p + 1) % totalPages)
    }, SLIDE_MS)
    return () => window.clearTimeout(t)
  }, [paused, totalPages, page])

  const safePage = Math.min(page, totalPages - 1)
  const startIdx = safePage * PAGE_SIZE
  const pageItems = items.slice(startIdx, startIdx + PAGE_SIZE)

  // Gentle rotation: one card at a time on the current page wears a soft glow.
  const [highlight, setHighlight] = useState(0)
  useEffect(() => {
    setHighlight(0)
    if (pageItems.length <= 1) return
    const t = window.setInterval(() => setHighlight((h) => (h + 1) % pageItems.length), HIGHLIGHT_MS)
    return () => window.clearInterval(t)
  }, [safePage, pageItems.length])

  const goPrev = () => setPage((p) => (p - 1 + totalPages) % totalPages)
  const goNext = () => setPage((p) => (p + 1) % totalPages)

  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now)

  return (
    <div className="board">
      <header className="board-header">
        <div className="board-brand">
          <div className="board-emblem-wrap">
            <img
              src={`${import.meta.env.BASE_URL}logo1.png`}
              alt="Gainwell Logo"
              className="board-emblem-img"
            />
          </div>
          <div className="board-brand-text">
            <span className="board-brand-champ">CHAMP</span>
            <span className="board-brand-tagline">Wall of Recognition</span>
          </div>
        </div>
        <div className="board-clock">
          <div className="board-time">{formatIstClock(now)}</div>
          <div className="board-date">{dateLabel} · IST</div>
        </div>
      </header>

      {totalPages > 1 && (
        <div className="board-progress-track" aria-hidden>
          <div
            key={`${safePage}-${paused ? 'paused' : 'running'}`}
            className={paused ? 'board-progress-bar paused' : 'board-progress-bar'}
            style={{ animationDuration: `${SLIDE_MS}ms` }}
          />
        </div>
      )}

      <main className="board-main">
        {feed.error ? (
          <div className="board-empty">Can't reach the CHAMP feed right now — retrying…</div>
        ) : items.length === 0 ? (
          <div className="board-empty">
            No recognitions yet — be the first! Message CHAMP on WhatsApp.
          </div>
        ) : (
          <div key={safePage} className="board-grid board-slide-in">
            {pageItems.map((item, i) => (
              <BoardCard key={item.id} item={item} highlight={i === highlight} />
            ))}
          </div>
        )}
      </main>

      <footer className="board-footer">
        {items.length > 0 && (
          <div className="board-pager" aria-label="Slideshow pagination">
            <span className="board-pager-info">
              Showing {startIdx + 1}–{startIdx + pageItems.length} of {items.length}
              {totalPages > 1 && ` · Page ${safePage + 1} of ${totalPages}`}
            </span>
            {totalPages > 1 && (
              <>
                <div className="board-pager-dots" role="tablist" aria-label="Slides">
                  {Array.from({ length: totalPages }, (_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={idx === safePage ? 'board-dot active' : 'board-dot'}
                      onClick={() => setPage(idx)}
                      aria-label={`Page ${idx + 1}`}
                      aria-selected={idx === safePage}
                    />
                  ))}
                </div>
                <div className="board-pager-controls">
                  <button type="button" className="board-pager-btn" onClick={goPrev} aria-label="Previous page">
                    ‹ Prev
                  </button>
                  <button
                    type="button"
                    className="board-pager-btn"
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
                  >
                    {paused ? '▶ Resume' : '❚❚ Pause'}
                  </button>
                  <button type="button" className="board-pager-btn" onClick={goNext} aria-label="Next page">
                    Next ›
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        <div className="board-cta">
          Give recognition on WhatsApp — message <span className="wa">CHAMP</span>
        </div>
        <div className="board-subcta">Spot great work. Say it in one line. It lands here.</div>
      </footer>
    </div>
  )
}

function BoardCard({ item, highlight }: { item: FeedItem; highlight: boolean }): React.ReactElement {
  return (
    <article
      className={highlight ? 'board-card highlight' : 'board-card'}
      style={{ borderLeftColor: item.behaviour.colour }}
    >
      <div className="board-who">
        {item.giver.name}
        <span className="board-arrow" aria-label="recognised">
          →
        </span>
        {item.recipient.name}
      </div>
      <p className="board-reason">“{item.reason}”</p>
      <div className="board-meta">
        <span className="board-chip">
          <span className="chip-dot" style={{ background: item.behaviour.colour }} aria-hidden />
          {item.behaviour.name}
        </span>
        <span>{timeAgo(item.createdAt)}</span>
        <span>{item.recipient.site}</span>
      </div>
    </article>
  )
}
