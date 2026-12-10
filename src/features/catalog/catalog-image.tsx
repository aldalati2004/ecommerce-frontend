"use client";

import Image from "next/image";
import { useState } from "react";

export function CatalogImage({ source, name, width, height }: { source: string | null; name: string; width: number; height: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  return source && failed !== source
    ? <Image unoptimized src={source} alt={name} width={width} height={height} className="product-image" onError={() => setFailed(source)} />
    : <span className="image-placeholder" aria-hidden="true"><span /></span>;
}
