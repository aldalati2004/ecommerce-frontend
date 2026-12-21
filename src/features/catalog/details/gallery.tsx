"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { Icon } from "./icon";

export function Gallery({ photos, name, locale }: { photos: string[]; name: string; locale: ShopLocale }) {
  const { catalog } = shopMessages(locale);
  const ar = locale === "ar";
  const [selected, setSelected] = useState(photos[0]);
  const [failed, setFailed] = useState<string[]>([]);
  const [zoom, setZoom] = useState(false);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const images = photos.filter(photo => !failed.includes(photo));
  const index = Math.max(0, images.indexOf(selected));
  const source = images[index];

  function magnify(x?: number, y?: number) {
    const box = frame.current;
    setZoom(!zoom);
    if (!box || zoom) return;
    const rect = box.getBoundingClientRect();
    const left = x === undefined ? rect.width / 2 : x - rect.left;
    const top = y === undefined ? rect.height / 2 : y - rect.top;
    requestAnimationFrame(() => box.scrollTo(left, top));
  }

  function pick(i: number) {
    setSelected(images[(i + images.length) % images.length]);
    setZoom(false);
  }
  function navigate(event: KeyboardEvent) {
    const key = event.key;
    if (key === "ArrowRight" || key === "ArrowLeft") {
      event.preventDefault();
      pick(index + ((key === "ArrowRight") !== ar ? 1 : -1));
    }
  }
  function start(event: TouchEvent) {
    const point = event.touches[0];
    touch.current = !zoom && event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
  }
  function end(event: TouchEvent) {
    if (!touch.current) return;
    const dx = event.changedTouches[0].clientX - touch.current.x;
    const dy = event.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      pick(index + ((dx < 0) !== ar ? 1 : -1));
    }
  }
  function broken(photo: string) {
    setFailed(old => old.includes(photo) ? old : [...old, photo]);
    setZoom(false);
  }
  if (!source) return <div className="pd-no-photo">
    <Icon name="image" />{ar ? "لا تتوفّر صورة" : "Image unavailable"}
  </div>;

  const controls = images.length > 1 && <>
    <button className="pd-round pd-prev" type="button" aria-label={catalog.previous} onClick={() => pick(index - 1)}>
      <Icon name="arrow" />
    </button>
    <button className="pd-round pd-next" type="button" aria-label={catalog.next} onClick={() => pick(index + 1)}>
      <Icon name="arrow" />
    </button>
    <span className="pd-position" dir="ltr" aria-live="polite">{index + 1} / {images.length}</span>
  </>;
  const thumbnails = images.length > 1 && <div className="pd-thumbs" role="group" aria-label={catalog.productPhotos}>
    {images.map((photo, i) => <button type="button" key={photo} aria-pressed={i === index}
      aria-label={catalog.showPhoto(String(i + 1))} onClick={() => pick(i)}>
      <Image unoptimized src={photo} alt="" width={68} height={68} loading="lazy" onError={() => broken(photo)} />
    </button>)}
  </div>;
  const zoomLabel = zoom ? (ar ? "تصغير" : "Zoom out") : (ar ? "تكبير" : "Zoom in");

  return <section className="pd-gallery" aria-label={catalog.productPhotos} onKeyDown={navigate}>
    {thumbnails}
    <div className="pd-stage" onTouchStart={start} onTouchEnd={end}>
      <button type="button" className="pd-image" aria-label={catalog.enlargePhoto} aria-haspopup="dialog"
        onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
        <Image unoptimized src={source} alt={name} width={800} height={800} loading="eager" fetchPriority="high"
          onError={() => broken(source)} />
        <span className="pd-round"><Icon name="expand" /></span>
      </button>
      {controls}
    </div>
    {photos.some(photo => photo.includes("/photos/storefront-catalog/")) &&
      <a className="pd-credit text-link" href="/catalog-photo-credits.html" target="_blank" rel="noreferrer">{catalog.photoCredits}</a>}
    <dialog aria-label={catalog.productPhotos} className="pd-viewer" ref={dialog}
      onClose={() => { setOpen(false); setZoom(false); }}>
      <header>
        <strong><bdi>{name}</bdi></strong>
        <button type="button" className="pd-round" aria-label={zoomLabel} aria-pressed={zoom}
          onClick={() => magnify()}><Icon name={zoom ? "shrink" : "zoom"} /></button>
        <button type="button" className="pd-round" aria-label={catalog.closePhotos}
          onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </header>
      <div className="pd-stage" onTouchStart={start} onTouchEnd={end}>
        <div ref={frame} className="pd-scroll" dir="ltr" key={source}>
          {open && <button className="pd-image" type="button" aria-label={zoomLabel} data-zoom={zoom}
            onClick={event => event.detail ? magnify(event.clientX, event.clientY) : magnify()}>
            <Image unoptimized src={source} alt={name} width={1600} height={1600} onError={() => broken(source)} />
          </button>}
        </div>
        {controls}
      </div>
      {thumbnails}
    </dialog>
  </section>;
}
