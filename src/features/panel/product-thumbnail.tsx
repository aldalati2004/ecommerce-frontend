"use client";

import { useState } from "react";
import { PanelIcon } from "./display";

export function ProductThumbnail({ source }: { source: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return <span className="inventory-thumb" aria-hidden="true">
    {source && failed !== source ? (
      // The Laravel catalog serves the original media, including files added after the build.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={source} alt="" width="40" height="40" loading="lazy" onError={() => setFailed(source)} />
    ) : <PanelIcon name="inventory" />}
  </span>;
}
