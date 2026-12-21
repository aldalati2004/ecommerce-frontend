"use client";

import Image from "next/image";
import { useState } from "react";

export function CatalogImage({ source, name, width, height }: { source: string | null; name: string; width: number; height: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  return source && failed !== source
    ? <Image unoptimized src={source} alt={name} width={width} height={height} className="product-image" onError={() => setFailed(source)} />
    : <span className="image-placeholder" aria-hidden="true">
        <svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M6 14 24 5l18 9v20l-18 9-18-9zM6 14l18 9 18-9M24 23v20M15 9.5l18 9v8" />
        </svg>
      </span>;
}
