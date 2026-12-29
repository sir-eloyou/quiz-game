import { useState, useEffect } from "react";
import { db, type Game } from "./model";

export const gameFields =
  "code,created,phase,players,quiz,roster,archived,guest_room";
// Full records are only required by reports, roster previews and aggregate views.
export function useGames(scope: string, revision: number, ownerId: string) {
  const [result, set] = useState<{
    key: string;
    games: Game[];
    error?: string;
  }>();
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([scope, revision, attempt, ownerId]);
  useEffect(() => {
    if (!scope) {
      set(undefined);
      return;
    }
    const controller = new AbortController();
    const signal = controller.signal;
    async function fetchGames() {
      const client = db();
      const sessions: Game[] = [];
      const classId = scope.startsWith("class:") ? scope.slice(6) : "";
      const report = scope.startsWith("report:") ? scope.slice(7) : "";
      if (report) {
        const { data, error } = await client
          .from("desk_games")
          .select(gameFields)
          .eq("owner", ownerId)
          .eq("code", report)
          .abortSignal(signal)
          .maybeSingle();
        if (error) throw error;
        if (!data) throw Error("Result unavailable");
        return [data];
      }
      for (let i = 0; !signal.aborted; i += 100) {
        let query = client
          .from("desk_games")
          .select(gameFields)
          .eq("owner", ownerId);
        if (classId) query = query.eq("roster->>id", classId);

        if (scope === "aggregate")
          query = query
            .eq("archived", false)
            .eq("guest_room", false)
            .eq("phase", "finished");
        const page = await query
          .order("created", { ascending: false })
          .order("code", { ascending: false })
          .range(i, i + 99)
          .abortSignal(signal);
        if (page.error) throw page.error;
        sessions.push(...page.data);
        if (page.data.length < 100) break;
      }
      return sessions;
    }
    fetchGames()
      .then((games) => {
        if (!signal.aborted) set({ key, games });
      })
      .catch(() => {
        if (!signal.aborted)
          set({
            key,
            games: [],
            error: "Results unavailable. Check your connection or access.",
          });
      });
    return () => controller.abort();
  }, [key, scope, ownerId]);
  const current = result?.key === key ? result : undefined;
  return {
    games: current?.games ?? [],
    error: current?.error,
    loading: !!scope && !current,
    retry: () => retry((n) => n + 1),
  };
}
