"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import electronics from "../../../../public/storefront/electronics-hero.webp";

export type Slide = { name: string; image: string; href: string; audio: boolean };

export function Showcase({ slides, locale }: { slides: Slide[]; locale: ShopLocale }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const ar = locale === "ar";
  const available = slides.filter(item => !failed.includes(item.image));
  const current = index % available.length;
  const slide = available[current];
  if (!slide) return null;
  const change = (offset: number) => setIndex((current + offset + available.length) % available.length);
  const more = available.length > 1;
  return <section className="market-hero" data-audio={slide.audio}
    aria-label={ar ? "أقسام مختارة" : "Featured categories"}
    onTouchStart={event => {
      const point = event.touches[0];
      touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
    }}
    onTouchEnd={event => {
      if (!touch.current) return;
      const dx = event.changedTouches[0].clientX - touch.current.x;
      const dy = event.changedTouches[0].clientY - touch.current.y;
      touch.current = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) change((dx < 0) !== ar ? 1 : -1);
    }}
    onKeyDown={event => {
      if (!more || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      change((event.key === "ArrowRight") !== ar ? 1 : -1);
    }}>
    <div className="market-art" key={slide.image}>
      <Image src={slide.audio ? electronics : slide.image} alt="" fill sizes="(max-width: 700px) 56vw, 720px"
        unoptimized={!slide.audio} loading="eager" fetchPriority="high"
        onError={() => setFailed(old => [...old, slide.image])} />
    </div>
    <div className="market-pitch" aria-live="polite" aria-atomic="true">
      <p>{slide.audio ? (ar ? "سماعات وصوت" : "Audio") : (ar ? "قسم مختار" : "Featured category")}</p>
      <h1>{slide.audio ? (ar ? <>صوت يرافقك <em>كل يوم</em></> : <>Sound for <em>every day</em></>)
        : <bdi>{latinDigits(slide.name)}</bdi>}</h1>
      <Link className="market-action" href={slide.href} prefetch={false}>
        {ar ? "تسوّق الآن" : "Shop now"}<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 12h16m-6-6 6 6-6 6" />
        </svg>
      </Link>
    </div>
    {more && <div className="market-controls">
      <button type="button" aria-label={ar ? "السابق" : "Previous slide"} onClick={() => change(-1)}><span /></button>
      {available.map((entry, i) => <button key={entry.href} type="button" aria-label={latinDigits(entry.name)}
        aria-current={i === current ? "true" : undefined} onClick={() => setIndex(i)}><i /></button>)}
      <button type="button" aria-label={ar ? "التالي" : "Next slide"} onClick={() => change(1)}><span /></button>
    </div>}
  </section>;
}
