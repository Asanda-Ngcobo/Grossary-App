'use client'
import { useState, useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'

const CARD_H = 190   // full card height (px)
const PEEK = 64      // visible strip of each stacked card (px)
const DURATION = 450 // zoom animation (ms)

const gradients = [
  "from-zinc-900 to-zinc-700",
  "from-cyan-600 to-cyan-400",
  "from-purple-950 to-purple-600",
  "from-green-700 to-green-500",
  "from-red-950 to-red-600",
]

function getCardStyle(name) {
  const n = name?.toLowerCase() ?? ""
  if (n.includes("shoprite")) return { tw: "from-purple-700 to-purple-500", style: {} }
  if (n.includes("checkers"))
    return { tw: "", style: { background: "linear-gradient(135deg, #38A8AE, #2d8f94)" } }
  if (n.includes("pick n pay") || n.includes("pnp"))
    return { tw: "from-blue-700 to-blue-500", style: {} }
  if (n.includes("woolworths") || n.includes("woolies"))
    return { tw: "from-zinc-900 to-zinc-700", style: {} }
  if (n.includes("spar"))
    return { tw: "", style: { background: "linear-gradient(135deg, #157946, #0f5c36)" } }
  return { tw: "", style: {} }
}

function formatCardNumber(number = "") {
  return String(number).replace(/\D/g, "").replace(/(.{4})/g, "$1 ").trim()
}

export default function CardList({ cards }) {
  // zoom = { id, rect, open }  -> rect is where the card was when tapped
  const [zoom, setZoom] = useState(null)
  const barcodeRef = useRef(null)
  const cardRefs = useRef({})
  const timer = useRef(null)

  const getStyleFor = (card, index) => {
    const { tw, style } = getCardStyle(card.name)
    return {
      className: `bg-gradient-to-br ${tw || gradients[index % gradients.length]}`,
      style,
    }
  }

  function openCard(card) {
    const el = cardRefs.current[card.id]
    if (!el) return
    clearTimeout(timer.current)
    const r = el.getBoundingClientRect()
    setZoom({
      id: card.id,
      rect: { top: r.top, left: r.left, width: r.width, height: r.height },
      open: false,
    })
    // next frame: flip to fullscreen so the CSS transition runs
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setZoom((z) => (z ? { ...z, open: true } : z)))
    )
  }

  function closeCard() {
    setZoom((z) => (z ? { ...z, open: false } : z))
    timer.current = setTimeout(() => setZoom(null), DURATION)
  }

  // draw barcode when zoomed
  useEffect(() => {
    if (!zoom || !barcodeRef.current) return
    const card = cards.find((c) => c.id === zoom.id)
    if (!card) return
    JsBarcode(barcodeRef.current, String(card.card_number), {
      format: "CODE128",
      lineColor: "#000",
      width: 2.5,
      height: 100,
      displayValue: false,
      margin: 0,
    })
  }, [zoom?.id, cards])

  // lock page scroll while zoomed
  useEffect(() => {
    if (!zoom) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = prev }
  }, [!!zoom])

  useEffect(() => () => clearTimeout(timer.current), [])

  if (!cards || cards.length === 0) return null

  const zoomedCard = zoom ? cards.find((c) => c.id === zoom.id) : null
  const zoomedIndex = zoomedCard ? cards.indexOf(zoomedCard) : 0
  const zoomedLook = zoomedCard ? getStyleFor(zoomedCard, zoomedIndex) : null

  return (
    <>
      {/* ---------- Wallet-style stack ---------- */}
      <div
        className="relative w-full px-4 mt-4"
        style={{ height: (cards.length - 1) * PEEK + CARD_H }}
      >
        {cards.map((card, index) => {
          const { className, style } = getStyleFor(card, index)
          const hidden = zoom?.id === card.id
          return (
            <div
              key={card.id}
              ref={(el) => (cardRefs.current[card.id] = el)}
              onClick={() => openCard(card)}
              className={`${className} absolute left-4 right-4 cursor-pointer select-none overflow-hidden
                rounded-2xl text-white
                shadow-[0_-3px_12px_rgba(0,0,0,0.3)]
                transition-[filter,opacity] duration-150 active:brightness-90`}
              style={{
                ...style,
                top: index * PEEK,
                height: CARD_H,
                zIndex: index + 1,
                opacity: hidden ? 0 : 1,
              }}
            >
              {/* gloss */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/25 via-transparent to-black/15" />

              {/* strip that stays visible when stacked */}
              <div className="relative flex items-center justify-between px-5 pt-4">
                <p className="text-lg font-semibold capitalize tracking-tight drop-shadow">
                  {card.name}
                </p>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/25 text-sm font-bold backdrop-blur-sm">
                  {card.name?.[0]?.toUpperCase()}
                </div>
              </div>

              {/* only the front (last) card shows this fully */}
              <p className="absolute bottom-4 left-5 text-xs uppercase tracking-widest opacity-60">
                Tap to scan
              </p>
            </div>
          )
        })}
      </div>

      {/* ---------- Zoomed card (animates from its stack position) ---------- */}
      {zoom && zoomedCard && (
        <div
          onClick={closeCard}
          className={`${zoomedLook.className} fixed z-50 overflow-hidden text-white cursor-pointer
            transition-all ease-[cubic-bezier(0.32,0.72,0,1)]`}
          style={{
            ...zoomedLook.style,
            transitionDuration: `${DURATION}ms`,
            top: zoom.open ? 0 : zoom.rect.top,
            left: zoom.open ? 0 : zoom.rect.left,
            width: zoom.open ? "100vw" : zoom.rect.width,
            height: zoom.open ? "100dvh" : zoom.rect.height,
            borderRadius: zoom.open ? 0 : 16,
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/15 to-transparent" />

          {/* Landscape layout: rotated 90deg and sized to the screen */}
          <div
            className={`absolute flex flex-col items-center justify-between px-8 py-6
              transition-opacity ${zoom.open ? "opacity-100 delay-300" : "opacity-0"}`}
            style={{
              top: 0,
              left: "100%",
              width: "100dvh",
              height: "100vw",
              transformOrigin: "top left",
              transform: "rotate(90deg)",
              transitionDuration: "250ms",
            }}
          >
            <p className="text-xs uppercase tracking-widest opacity-40">Tap to close</p>

            <div className="flex w-full flex-col items-center gap-3">
              <p className="text-4xl font-extrabold capitalize tracking-tight drop-shadow">
                {zoomedCard.name}
              </p>
              <div className="w-full max-w-md rounded-md bg-white px-5 py-4 shadow-2xl">
                <svg ref={barcodeRef} className="w-full" />
              </div>
              <p className="font-mono text-lg tracking-widest opacity-70">
                {formatCardNumber(zoomedCard.card_number)}
              </p>
            </div>

            <p className="text-xs uppercase tracking-widest opacity-40">Tap to close</p>
          </div>
        </div>
      )}
    </>
  )
}