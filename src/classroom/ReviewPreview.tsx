import type { Question } from "./model";
export function ReviewPreview({ questions }: { questions: Question[] }) {
  return (
    <>
      <ol className="stack review-list">
        {questions.map((q, index) => (
          <li key={index}>
            <small>
              {index + 1} · {q.kind}
            </small>
            <h3>{q.text}</h3>
            {q.options?.map((o, i) => (
              <p key={i}>
                {o.text}
                {o.match && " → " + o.match}
              </p>
            ))}
            {q.wordHint && <p>Hint · {q.wordHint}</p>}
            <p>
              Answer ·{" "}
              {q.key
                .map((k) => q.options?.find((o) => o.id === k)?.text || k)
                .join(" / ")}
            </p>
            {q.note && <p>{q.note}</p>}
          </li>
        ))}
      </ol>
      <details>
        <summary>Inspect full version</summary>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {JSON.stringify(questions, null, 2)}
        </pre>
      </details>
    </>
  );
}
