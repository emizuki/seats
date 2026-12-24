"use client";

import { useState } from "react";

export function Share() {
  const [copied, setCopied] = useState(false);
  return <button className="share" onClick={async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname);
      setCopied(true);
    } catch {
      window.prompt("Copy the event URL", location.origin + location.pathname);
    }
  }}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2"/></svg>{copied ? "Link copied" : "Copy event link"}</button>;
}
