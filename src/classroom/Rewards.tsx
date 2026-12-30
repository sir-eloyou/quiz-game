import { useState } from "react";
import { ShopItemThumbnail } from "@/components/ShopItemThumbnail";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { SHOP_ITEMS as shop, SHOP_CATEGORIES, type ShopItem, type ShopCategory } from "@/lib/shopCatalog";
import { DEFAULT_LOOK } from "@/lib/characters";
import { rpc } from "./model";
import type { RecordCard } from "./Student";
import { linkedRewardsRpc, linkedRewardsIdentity, linkedRewardsDenied, type RewardsIdentity } from "./linkedRewards";

const SHOP_PAGE_SIZE = 6;
const goals = [
  { id: "finish", title: "Finish a graded quiz", target: 1, amount: 5 },
  { id: "correct", title: "Get 3 answers right", target: 3, amount: 10 },
  { id: "streak", title: "Get 3 right in a row", target: 3, amount: 15 },
];
type Action = {
  id: string;
  title: string;
  amount: number;
  slot?: string;
  action: "claim" | "buy" | "wear" | "remove";
  label: string;
};
export type RewardData = {
  day: string;
  daily: Record<string, number>;
  claims: Record<string, string>;
  gear: Record<string, string>;
  inventory: string[];
  seasons: {
    period: string;
    rank: number;
    me: boolean;
    points: number;
    games: number;
    size: number;
  }[];
};
const stages = [
  { xp: 200, name: "Spark" },
  { xp: 500, name: "Wings" },
  { xp: 900, name: "Nova" },
];
export function styleFor(card: RecordCard, gear = card.gear) {
  return [
    ...stages.filter((s) => card.xp >= s.xp).map((s) => s.name.toLowerCase()),
    ...Object.values(gear),
  ].join(",");
}
export function equippedRewardNames(card: RecordCard) {
 return shop.filter(item=>card.gear[item.slot]===item.id).map(item=>item.title);
}
function simulate(card: RecordCard, { action, id, slot, amount }: Action) {
  if (!slot)
    return {
      ...card,
      claims: { ...card.claims, [id]: card.day },
      coins: card.coins + amount,
    };
  const gear = { ...card.gear };
  if (action === "remove") delete gear[slot];
  else gear[slot] = id;
  return {
    ...card,
    gear,
    ...(action === "buy" && !card.inventory.includes(id)
      ? { inventory: [...card.inventory, id], coins: card.coins - amount }
      : {}),
  };
}
export function Rewards({
  card,
  identity,
  update,
  onAccessLost,
  openCollection,
  shopOnly,
  studentLabel,
  busy,
  setBusy,
}: {
  card: RecordCard;
  shopOnly: boolean;
  studentLabel: string;
  busy: boolean;
  setBusy: (v: boolean) => void;
  identity?: RewardsIdentity;
  onAccessLost?: (message:string)=>void;
  openCollection?:()=>void;
  update: (data: RecordCard) => void;
}) {
  const [view, show] = useState(shopOnly ? "Hero shop" : "Missions"),
    [period, setPeriod] = useState("week"),
    [item, preview] = useState<ShopItem>(shop[0]), [category, setCategory] = useState<ShopCategory>("All"), [shopPage, setShopPage] = useState(0);
  const [request, confirm] = useState<Action>(),
    [message, tell] = useState(""),
    [error, warn] = useState("");
  const filteredItems = shop.filter(i=>category==="All"||i.slot===category);
  const pages = Math.max(1, Math.ceil(filteredItems.length / SHOP_PAGE_SIZE));
  const page = Math.min(shopPage, pages-1);
  const visibleItems = filteredItems.slice(page*SHOP_PAGE_SIZE,(page+1)*SHOP_PAGE_SIZE);
  function chooseCategory(value:ShopCategory){setCategory(value);setShopPage(0);if(value!=="All"&&item.slot!==value){const first=shop.find(i=>i.slot===value);if(first)preview(first);}tell("");warn("");}
  const rows = card.seasons.filter((r) => r.period === period);
  const current = stages.filter((s) => card.xp >= s.xp).at(-1),
    next = stages.find((s) => s.xp > card.xp);
  const worn = card.gear[item.slot] === item.id,
    owned = card.inventory.includes(item.id);
  const label = worn
    ? "Remove"
    : owned
      ? "Equip"
      : "Buy & equip · " + item.amount + " coins";
  async function submit(a: Action, pin: string) {
    if (busy) return;
    setBusy(true);
    warn("");
    try {
      const result = linkedRewardsIdentity(identity)
        ? await linkedRewardsRpc(a.action,{linkId:identity.linkId,item:a.id,...(a.action==="claim"?{day:card.day}:{})})
        : identity ? await rpc<RecordCard>("progress", {
            ...identity,
            pin,
            action: a.action,
            item: a.id,
            day: card.day,
          })
        : simulate(card, a);
      update(result);
      confirm(undefined);
      tell(
        a.action === "claim"
          ? "Reward claimed · " + result.coins + " coins"
          : a.title + (a.action === "remove" ? " removed" : " equipped"),
      );
    } catch (e) {
      if(linkedRewardsIdentity(identity)&&linkedRewardsDenied((e as Error).message)){onAccessLost?.((e as Error).message);return;}
      warn((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function select(a: Action) {
    tell("");
    warn("");
    if (identity || a.action === "buy") confirm(a);
    else void submit(a, "");
  }
  return (
    <section className="sheet stack rewards">
      {shopOnly ? (
        <div>
          <h2>Hero Shop</h2>
          <p>Spend coins earned in this class. Gear stays with this student.</p>
          {linkedRewardsIdentity(identity)&&openCollection&&<button type="button" className="hero-unlock-link" disabled={busy} onClick={openCollection}>Unlock or equip class heroes →</button>}
        </div>
      ) : (
        <>
          <div className="line">
            <h2>Hero evolution · {current?.name ?? "Rookie"}</h2>
          </div>
          <small>
            {next
              ? next.xp - card.xp + " XP to unlock " + next.name
              : "All stages unlocked"}{" "}
            · Spark 200 XP · Wings 500 XP · Nova 900 XP
          </small>
          <div className="line">
            {["Missions", "Rankings"].map((v) => (
              <button
                key={v}
                disabled={busy}
                aria-pressed={v === view}
                onClick={() => {
                  show(v);
                  confirm(undefined);
                  warn("");
                  tell("");
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </>
      )}
      {request ? (
        <form
          className="stack reward-tile"
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            const pin = linkedRewardsIdentity(identity)?"":String(new FormData(e.currentTarget).get("pin")??"");
            e.currentTarget.reset();
            void submit(request, pin);
          }}
        >
          <strong>
            {request.title} · {request.label}
          </strong>
          <p>
            {card.className} · {studentLabel}
          </p>
          {request.action === "buy" && (
            <strong className="gold">
              {card.coins} coins → {card.coins - request.amount} coins after
              purchase
            </strong>
          )}
          {identity && !linkedRewardsIdentity(identity) && (
            <label>
              Confirm with student PIN
              <input
                type="password"
                name="pin"
                autoComplete="off"
                inputMode="numeric"
                pattern="[0-9]{6,12}"
                required
                autoFocus
                disabled={busy}
              />
            </label>
          )}
          {linkedRewardsIdentity(identity)&&<small>✓ Confirm using your signed-in class account. No PIN needed.</small>}
          {error && <p role="alert">{error}</p>}
          <div className="line">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                confirm(undefined);
                warn("");
              }}
            >
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              {busy
                ? "Saving…"
                : !identity
                  ? "Simulate purchase"
                  : request.action === "buy"
                    ? "Confirm purchase"
                    : "Confirm"}
            </button>
          </div>
        </form>
      ) : view === "Missions" ? (
        <>
          <small>
            Earn coins in completed quizzes. Goals reset at midnight in Manila.
          </small>
          <div className="mission-grid">
            {goals.map((g) => {
              const count = Math.min(card.daily[g.id], g.target),
                claimed = card.claims[g.id] === card.day;
              const label = "Claim " + g.amount + " coins";
              return (
                <div key={g.id} className="reward-tile stack">
                  <strong>{g.title}</strong>
                  <progress aria-label={g.title} max={g.target} value={count} />
                  <small>
                    {count} / {g.target}
                  </small>
                  <button
                    className="primary"
                    disabled={busy || claimed || count < g.target}
                    onClick={() => select({ ...g, label, action: "claim" })}
                  >
                    {claimed ? "Claimed" : label}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      ) : view === "Hero shop" ? (
        <div className="reward-shop-expanded"><div className="shop-wallet"><div><small>CLASS COINS</small><strong className="gold">● {card.coins.toLocaleString()}</strong></div><small>{card.inventory.filter(id=>shop.some(x=>x.id===id)).length} / {shop.length} owned · No real money</small></div><div className="reward-shop">
          <div className="reward-tile stack">
            <CharacterAvatar
              {...(card.look ?? DEFAULT_LOOK)}
              size={190}
              rewards={styleFor(card, { ...card.gear, [item.slot]: item.id })}
            />
            <div className="shop-preview-label"><small>{worn?"YOUR EQUIPPED ITEM":"LIVE PREVIEW · Not equipped until confirmed"}</small><strong>{item.title} · {worn ? "Equipped" : owned ? "Owned" : "Preview"}</strong><p>{item.description}</p></div>
            <button
              className="primary"
              disabled={busy || (!owned && card.coins < item.amount)}
              onClick={() =>
                select({
                  ...item,
                  label,
                  action: worn ? "remove" : owned ? "wear" : "buy",
                })
              }
            >
              {!owned && card.coins < item.amount
                ? "Need " + (item.amount - card.coins) + " more coins"
                : label}
            </button>
          </div>
          <div className="stack"><div className="shop-categories" role="group" aria-label="Shop category">{SHOP_CATEGORIES.map(([key,label])=><button type="button" key={key} aria-pressed={category===key} disabled={busy} onClick={()=>chooseCategory(key)}>{label}</button>)}</div><div className="shop-catalog">
            {visibleItems.map((i) => (
              <button
                disabled={busy}
                key={i.id}
                aria-pressed={i === item}
                onClick={() => {
                  preview(i);
                  tell("");
                }}
              >
                <ShopItemThumbnail item={i}/><strong>{i.title}</strong><small>{SHOP_CATEGORIES.find(x=>x[0]===i.slot)?.[1]}</small>
                <span className="gold">
                  {card.gear[i.slot] === i.id
                    ? "Equipped"
                    : card.inventory.includes(i.id)
                      ? "Owned"
                      : i.amount + " coins"}
                </span>
              </button>
            ))}
          </div><div className="shop-pagination" aria-label="Shop pagination"><p role="status" aria-live="polite">Showing {page*SHOP_PAGE_SIZE+1}–{Math.min((page+1)*SHOP_PAGE_SIZE,filteredItems.length)} of {filteredItems.length} items</p>{pages>1&&<div className="shop-page-actions"><button type="button" aria-label="Previous shop page" disabled={busy||page===0} onClick={()=>setShopPage(page-1)}>← Previous</button><span aria-label="Current page">Page {page+1}/{pages}</span><button type="button" aria-label="Next shop page" disabled={busy||page===pages-1} onClick={()=>setShopPage(page+1)}>Next →</button></div>}</div></div>
        </div></div>
      ) : (
        <>
          <div className="line">
            {["week", "month", "quarter"].map((p) => (
              <button
                key={p}
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
              >
                This {p}
              </button>
            ))}
          </div>
          <small>
            Top five and your place by total quiz points · Manila time · Weeks
            start Monday
          </small>
          {!rows.length && <p>No graded results yet.</p>}
          {rows.map((r, i) => (
            <div key={i} className="season-row reward-tile" data-me={r.me}>
              <strong>
                #{r.rank} {r.me ? "You" : "Classmate"}
              </strong>
              <small>
                {r.games} {r.games === 1 ? "quiz" : "quizzes"}
              </small>
              <b>{r.points.toLocaleString("en-US")} pts</b>
            </div>
          ))}
        </>
      )}
      {message && (
        <strong className="gold" role="status">
          {message}
        </strong>
      )}
    </section>
  );
}
