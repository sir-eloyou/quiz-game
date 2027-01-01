"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { ModerationRole } from "@/lib/supabase/moderation";
import { DataSaverToggle } from "@/components/DataSaverToggle";
import { signOutAction } from "@/app/auth/actions";

export function HeaderMenu({ signedIn, home, role = null }: { signedIn: boolean; home: boolean; role?: ModerationRole | null }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const shell = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const path = usePathname();
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!shell.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
    };
    const wide = window.matchMedia("(min-width: 1101px)");
    const resize = () => { if (wide.matches) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    wide.addEventListener("change", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      wide.removeEventListener("change", resize);
    };
  }, [open]);

  function link(href: string, label: string) {
    const current = href === "/#game-hub" ? home : path === href || (href !== "/" && path.startsWith(href + "/"));
    return (
      <Link
        href={href}
        aria-current={current ? "page" : undefined}
        onClick={() => setOpen(false)}
        className={"cq-nav-link"+(href==="/#game-hub"?" cq-nav-play":href==="/login"?" cq-nav-signin":"")}
      >
        {label}
      </Link>
    );
  }

  return (
    <div className="cq-header-navigation" ref={shell}>
      <button
        type="button"
        ref={trigger}
        className="cq-menu-trigger"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            requestAnimationFrame(() => nav.current?.querySelector<HTMLElement>("a,button")?.focus());
          }
        }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"} />
        </svg>
        <span>Menu</span>
      </button>
      <nav ref={nav} id={id} aria-label="Main navigation" className="cq-navigation" data-open={open}>
        <div className="cq-nav-main">
          {link("/#game-hub", "Play")}
          {link("/join", "Join game")}
          {link("/library", "Library")}
        </div>
        <div className="cq-nav-account">
        {signedIn ? (
          <>
            {link("/classroom", "My Classroom")}
            {link("/my-classes", "My Classes")}
            {role === "master" && link("/admin", "Admin")}
            {role === "reviewer" && link("/review", "Review")}
            {link("/profile", "Profile")}
          </>
        ) : link("/login", "Sign in")}
        <div className="cq-nav-data"><DataSaverToggle /></div>
        {signedIn && <form className="cq-nav-signout" action={signOutAction}>
          <button type="submit" className="cq-nav-link cq-signout">Sign out</button>
        </form>}
        </div>
      </nav>
    </div>
  );
}
