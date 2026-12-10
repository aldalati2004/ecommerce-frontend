"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";
import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";
import { CatalogImage } from "./catalog-image";

export function ProductGallery({ photos, name, locale }: { photos: string[]; name: string; locale: ShopLocale }) {
  const [selected, setSelected] = useState(0);
  const viewer = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const viewerId = useId();
  const { catalog } = shopMessages(locale);
  const image = photos[selected] ?? photos[0];

  return (
    <div className="product-gallery">
      {image ? <button className="product-media product-zoom" type="button" aria-haspopup="dialog"
        aria-controls={viewerId} aria-label={catalog.enlargePhoto} onClick={() => viewer.current?.showModal()}>
        <CatalogImage source={image} name={name} width={760} height={570} />
        <span className="product-zoom-label" aria-hidden="true">{catalog.enlargePhoto}</span>
      </button> : <div className="product-media">
        <CatalogImage source={image ?? null} name={name} width={760} height={570} />
      </div>}
      {image && <dialog id={viewerId} aria-labelledby={titleId} className="product-photo-dialog" ref={viewer}
        onClick={(event) => { if (event.target === event.currentTarget) viewer.current?.close(); }}>
        <div className="product-photo-panel">
          <header className="product-photo-toolbar">
            <h2 id={titleId} dir="auto">{name}</h2>
            <form method="dialog"><button className="drawer-close" aria-label={catalog.closePhotos}>×</button></form>
          </header>
          <div className="product-photo-preview">
            <CatalogImage source={image} name={name} width={1200} height={900} />
          </div>
          {photos.length > 1 && <div className="product-photo-toolbar" role="group" aria-label={catalog.productPhotos}>
            <button type="button" className="button secondary" onClick={() => setSelected((selected + photos.length - 1) % photos.length)}>{catalog.previous}</button>
            <span className="muted" aria-live="polite">{catalog.photoPosition(displayQuantity(selected + 1, locale), displayQuantity(photos.length, locale))}</span>
            <button type="button" className="button secondary" onClick={() => setSelected((selected + 1) % photos.length)}>{catalog.next}</button>
          </div>}
        </div>
      </dialog>}
      {photos.length > 1 && (
        <div className="gallery-thumbnails" role="group" aria-label={catalog.productPhotos}>
          {photos.map((photo, index) => (
            <button type="button" className="gallery-thumbnail" key={photo} aria-pressed={selected === index}
              aria-label={catalog.showPhoto(displayQuantity(index + 1, locale))} onClick={() => setSelected(index)}>
              <Image unoptimized src={photo} alt="" width={64} height={64} />
            </button>
          ))}
        </div>
      )}
      {photos.some((photo) => photo.includes("/photos/storefront-catalog/")) && (
        <a className="gallery-credit text-link" href="/catalog-photo-credits.html" target="_blank" rel="noreferrer">
          {catalog.photoCredits}
        </a>
      )}
    </div>
  );
}
