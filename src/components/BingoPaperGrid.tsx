import "@/classroom/bingo-stage.css";

type GridProps = {
  card: readonly number[];
  marked: ReadonlySet<number>;
  fresh?: number | null;
  spotlight?: { latest?: number | null; line?: readonly number[] };
};

export function BingoPaperGrid({card, marked, fresh, spotlight}: GridProps) {
  return <div className={spotlight ? "bingo-grid cq-spot-grid" : "bingo-grid"}
    aria-label={spotlight ? "Spotlight Bingo card" : undefined}>
    {[..."BINGO"].map(letter => <b key={letter} className="bingo-letter">{letter}</b>)}
    {card.map((n,i) => {
      const hit = marked.has(n);
      const latest = spotlight?.latest === n;
      return <span key={n} data-marked={hit} data-burst={fresh === n && hit}
        data-line={spotlight && (spotlight.line?.includes(i) ?? false)}
        data-latest={spotlight && latest}
        aria-label={n + (hit ? ", marked" : "") + (latest ? ", latest draw" : "")}>
        <b>{n}</b>{hit && <small aria-hidden>✓</small>}
        {fresh === n && <i className="bingo-sparks" aria-hidden><i/><i/><i/><i/></i>}
      </span>;
    })}
  </div>;
}
