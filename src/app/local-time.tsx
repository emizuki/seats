"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function LocalTime({ iso }: { iso: string }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return <time dateTime={iso}>{new Date(iso).toLocaleString("en-US", {
    weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: hydrated ? undefined : "UTC", timeZoneName: "short",
  })}</time>;
}
