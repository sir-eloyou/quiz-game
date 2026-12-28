"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { db } from "@/classroom/model";

export default function TVLink({
  token,
  group,
}: {
  token: string;
  group: boolean;
}) {
  const [link, setLink] = useState(""),
    [busy, setBusy] = useState(false),
    [message, say] = useState("");
  async function change(enabled: boolean) {
    setBusy(true);
    say("");
    try {
      const { data, error } = await db()
        .rpc(group ? "quest_group_link" : "quest_tv_link", {
          player_token: token,
          enabled,
        })
        .abortSignal(AbortSignal.timeout(8000));
      if (error || (enabled && !data)) throw Error();
      setLink(
        enabled
          ? location.origin + "/watch#" + (group ? "group:" : "") + data
          : "",
      );
      say(enabled ? "" : "Link disabled.");
    } catch {
      say("Could not confirm the change. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="tv-share">
      <summary>Spectator TV · Share link & QR</summary>
      <p>
        Anyone with this link can see nicknames, heroes and scores. It expires
        after the match.
      </p>
      {link && (
        <>
          <QRCodeSVG
            value={link}
            size={176}
            marginSize={4}
            title="Scan to watch this match"
          />
          <input
            readOnly
            aria-label="Watch link"
            value={link}
            onFocus={(e) => e.target.select()}
          />
          <div className="line">
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  say("Copied!");
                } catch {
                  say("Select and copy the link above.");
                }
              }}
            >
              Copy link
            </button>
            <a href={link} target="_blank" rel="noopener noreferrer">
              Open TV ↗
            </a>
          </div>
        </>
      )}
      <button disabled={busy} onClick={() => change(!link)}>
        {link ? "Disable my link" : "Get TV link"}
      </button>
      <span role="status">{message}</span>
    </details>
  );
}
