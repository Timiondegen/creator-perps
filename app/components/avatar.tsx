"use client";

import { avatarSrc, initials } from "@/lib/utils";
import { useState } from "react";

export function Avatar({ url, name, size = 40 }: { url: string; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size };
  if (failed || !url) {
    return (
      <span
        style={style}
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-card-2 text-[10px] font-medium text-gold"
      >
        {initials(name)}
      </span>
    );
  }
  return (
    // Same-origin proxy so the share-card export is not blocked by Twitter's CDN.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarSrc(url)}
      alt=""
      width={size}
      height={size}
      style={style}
      className="shrink-0 rounded-full object-cover bg-card-2"
      onError={() => setFailed(true)}
    />
  );
}
