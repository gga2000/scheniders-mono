// A buyer's words on a cream card: the words, then the buyer's letter and
// name and the stars that buyer gave. Server-safe.

import { Stars } from "./icons";
import { initialOf, type ShownQuote } from "./quotes";

export function Who({ name, sub, rating }: { name: string; sub?: string; rating?: number }) {
  return (
    <div className="rh-who">
      <span className="rh-av" aria-hidden="true">
        {initialOf(name)}
      </span>
      <span>
        <b>
          <bdi>{name}</bdi>
        </b>
        {sub && <small>{sub}</small>}
      </span>
      {rating != null && <Stars count={rating} />}
    </div>
  );
}

export function QuoteCard({ quote, sub, reveal = true }: { quote: ShownQuote; sub?: string; reveal?: boolean }) {
  return (
    <div className={reveal ? "rh-qc rh-rv" : "rh-qc"}>
      <p>«{quote.text}»</p>
      <Who name={quote.author} sub={sub} rating={quote.rating} />
    </div>
  );
}
