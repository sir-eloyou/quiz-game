"use client";
import { TVPanel } from "@/components/tv/Share";
import { db } from "@/classroom/model";
import {tvShareUrl} from "@/lib/tvPair";
export default function TVLink({
  token,
  group,
}: {
  token: string;
  group: boolean;
}) {
  return (
    <TVPanel
      create={async (enabled, display_question) => {
        const { data, error } = await db()
          .rpc(group ? "quest_group_link_display" : "quest_tv_link_display", {
            player_token: token,
            enabled,
            display_question,
          })
          .abortSignal(AbortSignal.timeout(8000));
        if (error) throw error;
        return enabled && data ? tvShareUrl(group?"group":"match",data,location.origin) : "";
      }}
    />
  );
}
