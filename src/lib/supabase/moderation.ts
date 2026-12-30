import { cache } from "react";
import { createClient, getCurrentUser } from "./server";
export type ModerationRole = "master" | "reviewer";
export const getModerationRole = cache(async (): Promise<ModerationRole | null> => {
  try { const client=await createClient();const {data,error}=await client.rpc("quest_moderation_role");
    return !error&&(data==="master"||data==="reviewer")?data:null;
  } catch { return null; }
});
export async function moderationAccess() {
  const user=await getCurrentUser();
  if(!user||user.is_anonymous)return {user:null,role:null};
  return {user,role:await getModerationRole()};
}
