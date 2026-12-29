"use client";
import { useRef } from "react";
import { signOutAction } from "@/app/auth/actions";
import { useQuizSounds } from "@/lib/sounds";

export function Account({ email }: { email?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const sound = useQuizSounds();
  return (
    <>
      <button
        className="pf-outline"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a8 6 0 0 1 16 0v2" />
        </svg>
        Account
      </button>
      <dialog ref={ref} aria-labelledby="pf-settings">
        <div className="pf-title">
          <h2 id="pf-settings">Account</h2>
          <button
            type="button"
            className="pf-outline"
            onClick={() => ref.current?.close()}
          >
            Close
          </button>
        </div>
        {email && (
          <p>
            Signed in as <strong>{email}</strong>
          </p>
        )}
        <h3>Sound on this device</h3>
        <button
          role="switch"
          aria-label="Game music"
          aria-checked={sound.music}
          onClick={sound.toggleMusic}
        >
          Game music <span>{sound.music ? "On" : "Off"}</span>
        </button>
        <button
          role="switch"
          aria-label="Effects and hero voices"
          aria-checked={sound.enabled}
          onClick={sound.toggle}
        >
          Effects &amp; hero voices <span>{sound.enabled ? "On" : "Off"}</span>
        </button>
        <p>
          On a shared device, sign out when you finish. Home hero and sound
          preferences stay on this device.
        </p>
        <form action={signOutAction}>
          <button className="pf-outline">Sign out</button>
        </form>
      </dialog>
    </>
  );
}
