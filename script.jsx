import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'

const STORAGE_PREFIX = "newyearwish-"

function readJsonWish(id) {
  try {
    return JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${id}`))
  } catch (_error) {
    return null
  }
}

function writeJsonWish(wish) {
  if (!wish?.id) return
  localStorage.setItem(
    `${STORAGE_PREFIX}${wish.id}`,
    JSON.stringify({
      recipientName: wish.recipientName,
      senderName: wish.senderName,
    }),
  )
}

function makeLocalWishId() {
  if (window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(8)
    window.crypto.getRandomValues(bytes)
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 8)}`
}

async function copyText(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }

  const textarea = document.createElement("textarea")
  textarea.value = text
  textarea.style.position = "fixed"
  textarea.style.opacity = "0"
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand("copy")
  textarea.remove()
  if (!copied) throw new Error("Could not copy the wish link")
}

function getCountdown() {
  const difference = Math.max(0, new Date("2027-01-01T00:00:00").getTime() - Date.now())
  return {
    days: Math.floor(difference / 86400000),
    hours: Math.floor((difference / 3600000) % 24),
    minutes: Math.floor((difference / 60000) % 60),
    seconds: Math.floor((difference / 1000) % 60),
  }
}

function Fireworks() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas.getContext("2d")
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let particles = []
    let frame
    let timer

    const resize = () => {
      const ratio = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * ratio
      canvas.height = window.innerHeight * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
    }

    const burst = () => {
      if (reduceMotion || document.hidden) return
      const x = 40 + Math.random() * (window.innerWidth - 80)
      const y = 40 + Math.random() * (window.innerHeight * 0.45)
      const colors = ["#e6c676", "#a99cff", "#ffb3c8", "#8edcff", "#ffffff"]
      const color = colors[Math.floor(Math.random() * colors.length)]
      for (let index = 0; index < 28; index += 1) {
        const angle = (Math.PI * 2 * index) / 28
        const speed = 0.8 + Math.random() * 1.8
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          size: 1 + Math.random() * 1.2,
          color,
        })
      }
    }

    const animate = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      particles = particles.filter((particle) => particle.alpha > 0.03)
      particles.forEach((particle) => {
        particle.x += particle.vx
        particle.y += particle.vy
        particle.vy += 0.018
        particle.vx *= 0.992
        particle.alpha *= 0.976
        context.globalAlpha = particle.alpha
        context.fillStyle = particle.color
        context.beginPath()
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
        context.fill()
      })
      context.globalAlpha = 1
      frame = requestAnimationFrame(animate)
    }

    resize()
    animate()
    window.addEventListener("resize", resize)
    if (!reduceMotion) {
      timer = window.setInterval(burst, 1100)
      window.setTimeout(burst, 250)
    }

    return () => {
      cancelAnimationFrame(frame)
      clearInterval(timer)
      window.removeEventListener("resize", resize)
    }
  }, [])

  return <canvas ref={canvasRef} id="fireworks" aria-hidden="true" />
}

function App() {
  const params = new URLSearchParams(window.location.search)
  const sharedId = (params.get("w") || "").trim()
  const [recipientName, setRecipientName] = useState(
    (params.get("name") || "").trim().slice(0, 32) || "Someone Special",
  )
  const [senderName, setSenderName] = useState("")
  const [currentId, setCurrentId] = useState(sharedId)
  const [editToken, setEditToken] = useState(
    sharedId ? localStorage.getItem(`${STORAGE_PREFIX}edit-${sharedId}`) : "",
  )
  const [dialogOpen, setDialogOpen] = useState(false)
  const [recipientInput, setRecipientInput] = useState(
    recipientName === "Someone Special" ? "" : recipientName,
  )
  const [senderInput, setSenderInput] = useState("")
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState("")
  const [countdown, setCountdown] = useState(getCountdown)

  const showToast = (message) => {
    setToast(message)
    window.clearTimeout(showToast.timer)
    showToast.timer = window.setTimeout(() => setToast(""), 2200)
  }

  useEffect(() => {
    const timer = window.setInterval(() => setCountdown(getCountdown()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!sharedId) return

    const cached = readJsonWish(sharedId)
    if (cached) {
      setRecipientName(cached.recipientName)
      setSenderName(cached.senderName)
      setRecipientInput(cached.recipientName)
      setSenderInput(cached.senderName)
    }

    fetch(`/api/wishes/${encodeURIComponent(sharedId)}`)
      .then((response) => {
        if (!response.ok) throw new Error("Wish not found")
        return response.json()
      })
      .then((wish) => {
        setRecipientName(wish.recipientName)
        setSenderName(wish.senderName)
        setRecipientInput(wish.recipientName)
        setSenderInput(wish.senderName)
        writeJsonWish(wish)
      })
      .catch(async () => {
        try {
          const response = await fetch("./data/wishes.json", { cache: "no-store" })
          if (!response.ok) throw new Error("JSON unavailable")
          const data = await response.json()
          const wish = data.wishes?.find((item) => item.id === sharedId)
          if (wish) {
            setRecipientName(wish.recipientName)
            setSenderName(wish.senderName)
            setRecipientInput(wish.recipientName)
            setSenderInput(wish.senderName)
            writeJsonWish(wish)
          }
        } catch (_error) {
          if (!cached) showToast("This wish could not be loaded")
        }
      })
  }, [sharedId])

  const openEditor = () => {
    setRecipientInput("")
    setSenderInput("")
    setCurrentId("")
    setEditToken("")
    setDialogOpen(true)
  }

  const shareWish = async () => {
    if (!currentId) return

    const url = new URL(window.location.href)
    url.searchParams.delete("name")
    url.searchParams.set("w", currentId)

    const shareData = {
      title: "Happy New Year 2027",
      text: `${senderName} sent a Happy New Year 2027 wish to ${recipientName}!`,
      url: url.toString(),
    }

    if (navigator.share) {
      try {
        await navigator.share(shareData)
        return
      } catch (error) {
        if (error.name === "AbortError") return
      }
    }

    try {
      await copyText(url.toString())
      showToast("Wish link copied!")
    } catch (_error) {
      showToast("Could not copy automatically")
    }
  }

  const submitWish = async (event) => {
    event.preventDefault()
    const recipient = recipientInput.trim()
    const sender = senderInput.trim()
    if (!recipient) {
      showToast("Please enter the recipient's name")
      return
    }
    if (!sender) {
      showToast("Please enter your name")
      return
    }

    setSaving(true)
    try {
      const response = await fetch("/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientName: recipient,
          senderName: sender,
        }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.error || "Could not save the wish")
      }
      const wish = await response.json()

      const wishId = wish.id
      setCurrentId(wishId)
      setRecipientName(wish.recipientName)
      setSenderName(wish.senderName)
      writeJsonWish(wish)

      if (wish.editToken) {
        setEditToken(wish.editToken)
        localStorage.setItem(`${STORAGE_PREFIX}edit-${wishId}`, wish.editToken)
      }

      const url = new URL(window.location.href)
      url.searchParams.delete("name")
      url.searchParams.set("w", wishId)
      window.history.replaceState({}, "", url)
      setDialogOpen(false)
      showToast("Wish created!")
    } catch (error) {
      if (error.name !== "AbortError") showToast(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="stars" aria-hidden="true" />
      <Fireworks />
      <main className="wish-card">
        <div className="glow glow-one" aria-hidden="true" />
        <div className="glow glow-two" aria-hidden="true" />
        <section className="wish-content" aria-live="polite">
          <p className="eyebrow">A little wish for</p>
          <h1>{recipientName}</h1>
          <div className="year-lockup" aria-label="Happy New Year 2027">
            <span className="spark" aria-hidden="true" />
            <div>
              <p>Happy New Year</p>
              <strong>2027</strong>
            </div>
            <span className="spark" aria-hidden="true" />
          </div>
          <p className="wish">
            May this new year bring you<br />
            <em>joy, peace, and beautiful beginnings.</em>
          </p>
          {senderName && <p className="sender">With love, {senderName}</p>}
          <div className="countdown" aria-label="Countdown to 2027">
            {[
              ["days", countdown.days],
              ["hours", countdown.hours],
              ["minutes", countdown.minutes],
              ["seconds", countdown.seconds],
            ].map(([label, value], index) => (
              <React.Fragment key={label}>
                {index > 0 && <i />}
                <div>
                  <strong>{label === "days" ? String(value).padStart(3, "0") : String(value).padStart(2, "0")}</strong>
                  <span>{label}</span>
                </div>
              </React.Fragment>
            ))}
          </div>
        </section>
        <div className="wish-actions">
          <button
            className="name-button"
            type="button"
            aria-label="Create New Wish"
            onClick={openEditor}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 20.5h8.5M16.25 4.25a2.12 2.12 0 0 1 3 3L9.5 17l-4.25 1.25L6.5 14z" />
            </svg>
            <span>Create New Wish</span>
          </button>
          {currentId && (
            <button
              className="share-button"
              type="button"
              aria-label="Copy and share wish link"
              onClick={shareWish}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="18" cy="5" r="2.5" />
                <circle cx="6" cy="12" r="2.5" />
                <circle cx="18" cy="19" r="2.5" />
                <path d="M8.2 10.8l7.6-4.5M8.2 13.2l7.6 4.5" />
              </svg>
              <span>Share Wish</span>
            </button>
          )}
        </div>
      </main>

      {dialogOpen && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDialogOpen(false)
        }}>
          <form className="wish-dialog" onSubmit={submitWish}>
            <button className="close-button" type="button" aria-label="Close" onClick={() => setDialogOpen(false)}>×</button>
            <p className="dialog-eyebrow">Personalize</p>
            <h2>Create your New Year wish</h2>
            <label htmlFor="recipientInput">Their name</label>
            <input
              id="recipientInput"
              value={recipientInput}
              onChange={(event) => setRecipientInput(event.target.value)}
              maxLength="32"
              autoComplete="off"
              placeholder="Friend or family member"
              autoFocus
            />
            <label className="sender-label" htmlFor="senderInput">Your name</label>
            <input
              id="senderInput"
              value={senderInput}
              onChange={(event) => setSenderInput(event.target.value)}
              maxLength="32"
              autoComplete="name"
              placeholder="Enter your name"
            />
            <button className="create-button" type="submit" disabled={saving}>
              {saving ? "Creating..." : "Create Wish"}
            </button>
          </form>
        </div>
      )}
      {toast && <div className="toast visible" role="status" aria-live="polite">{toast}</div>}
    </>
  )
}

createRoot(document.getElementById("root")).render(<App />)
