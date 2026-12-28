"use client";
import { TVPanel } from "@/components/tv/Share";
import { db } from "@/classroom/model";
export default function TVLink({
  token,
  group,
}: {
  token: string;
  group: boolean;
}) {
  return (
    <TVPanel
      create={async (enabled) => {
        const { data, error } = await db()
          .rpc(group ? "quest_group_link" : "quest_tv_link", {
            player_token: token,
            enabled,
          })
          .abortSignal(AbortSignal.timeout(8000));
        if (error) throw error;
        return enabled && data
          ? location.origin + "/watch#" + (group ? "group:" : "") + data
          : "";
      }}
    />
  );
}
