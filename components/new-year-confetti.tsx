"use client";

import { useEffect } from "react";

// 1 January 2027 00:00 to the end of 7 January 2027, Lagos time (UTC+1).
const STARTS_AT = Date.parse("2027-01-01T00:00:00+01:00");
const ENDS_AT = Date.parse("2027-01-08T00:00:00+01:00");

const COLORS = ["#4FCA6A", "#005022", "#FFC83D", "#FF5A5F", "#3F7BFF", "#C300F5"];
// Set once the confetti has dropped; the login page clears it so every login gets a new one.
export const CONFETTI_SEEN_KEY = "new_year_confetti_2027";

const POUR_MS = 4500;
const MAX_MS = 14000;

type Piece = {
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
  sway: number;
  phase: number;
  spin: number;
  delay: number;
  color: string;
  round: boolean;
};

/** Drops one shower of confetti over the page, then removes itself. Returns a stop function. */
function dropConfetti() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.newYearConfetti = "";
  // pointer-events: none keeps everything underneath clickable.
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000";
  document.body.appendChild(canvas);

  let width = 0;
  let height = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  const rand = (min: number, max: number) => min + Math.random() * (max - min);
  const count = Math.round(Math.min(240, Math.max(110, width / 5)));
  const pieces: Piece[] = Array.from({ length: count }, () => ({
    x: Math.random(),
    y: -20,
    w: rand(6, 11),
    h: rand(9, 16),
    vy: rand(130, 260),
    sway: rand(12, 42),
    phase: rand(0, Math.PI * 2),
    spin: rand(2, 6),
    delay: rand(0, POUR_MS),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    round: Math.random() < 0.25,
  }));

  let raf = 0;
  let elapsed = 0;
  let last = performance.now();

  const stop = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    canvas.remove();
  };

  const frame = (now: number) => {
    // Capped so returning to a background tab does not make the pieces jump.
    const dt = Math.min(Math.max(now - last, 0), 50);
    last = now;
    elapsed += dt;
    ctx.clearRect(0, 0, width, height);

    let falling = false;
    for (const p of pieces) {
      if (p.y > height + 20) continue;
      falling = true;
      if (elapsed < p.delay) continue;
      p.y += (p.vy * dt) / 1000;
      const t = elapsed / 1000;
      ctx.save();
      ctx.translate(p.x * width + Math.sin(t * 1.6 + p.phase) * p.sway, p.y);
      ctx.rotate(Math.sin(t + p.phase) * 1.2);
      ctx.scale(1, Math.cos(t * p.spin + p.phase));
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }

    if (falling && elapsed < MAX_MS) raf = requestAnimationFrame(frame);
    else stop();
  };
  raf = requestAnimationFrame(frame);

  return stop;
}

/** Happy New Year confetti, once per login or app session rather than on every refresh. Switches itself on and off by date; safe to delete afterwards. */
export default function NewYearConfetti() {
  useEffect(() => {
    const now = Date.now();
    if (now >= ENDS_AT) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    try {
      if (sessionStorage.getItem(CONFETTI_SEEN_KEY)) return;
    } catch {
      return;
    }

    let stop = () => {};
    // A page already open at midnight starts on its own.
    const timer = window.setTimeout(
      () => {
        sessionStorage.setItem(CONFETTI_SEEN_KEY, "1");
        stop = dropConfetti();
      },
      Math.max(400, STARTS_AT - now)
    );
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, []);

  return null;
}
