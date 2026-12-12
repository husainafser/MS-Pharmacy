"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Thin progress bar at the top of the screen for every page change (links, back/forward,
 * search and filters). Shown after a short delay so fast navigations don't flash.
 */
type Listener = (active: boolean) => void;
const listeners = new Set<Listener>();
let active = false;

function setActive(next: boolean) {
  if (active === next) return;
  active = next;
  listeners.forEach((listener) => listener(next));
}

/** Call before a programmatic navigation (router.push/replace). */
export function startNavigationProgress() {
  setActive(true);
}

function isInternalNavigation(anchor: HTMLAnchorElement, event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  // Same page (or only a #hash change): nothing to wait for.
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const timers = useRef<{ show?: ReturnType<typeof setTimeout>; trickle?: ReturnType<typeof setInterval>; hide?: ReturnType<typeof setTimeout>; safety?: ReturnType<typeof setTimeout> }>({});

  useEffect(() => {
    const clear = () => {
      clearTimeout(timers.current.show);
      clearInterval(timers.current.trickle);
      clearTimeout(timers.current.hide);
      clearTimeout(timers.current.safety);
    };
    const onChange: Listener = (isActive) => {
      clear();
      if (isActive) {
        setProgress(8);
        timers.current.show = setTimeout(() => setVisible(true), 120);
        // Creep towards 90% while waiting; the last 10% happens when the page arrives.
        timers.current.trickle = setInterval(() => setProgress((value) => value + (90 - value) * 0.08), 300);
        timers.current.safety = setTimeout(() => setActive(false), 90_000);
      } else {
        setProgress(100);
        timers.current.hide = setTimeout(() => {
          setVisible(false);
          setProgress(0);
        }, 250);
      }
    };
    listeners.add(onChange);

    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (anchor instanceof HTMLAnchorElement && isInternalNavigation(anchor, event)) setActive(true);
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement;
      if (!event.defaultPrevented && form.method.toLowerCase() === "get") setActive(true);
    };
    const onPopState = () => setActive(true);
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    window.addEventListener("popstate", onPopState);
    return () => {
      clear();
      listeners.delete(onChange);
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // The new page has rendered: finish the bar.
  useEffect(() => {
    setActive(false);
  }, [pathname, searchParams]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[200] h-[3px]">
      <div
        className="h-full bg-primary shadow-[0_0_8px_var(--primary)] transition-[width,opacity] duration-300 ease-out"
        style={{ width: `${progress}%`, opacity: visible ? 1 : 0 }}
      />
    </div>
  );
}
