import { useState, useId } from "react";
import { Check, X, CircleHelp, ChevronDown } from "lucide-react";
import { availability, getBadges, getNotes, statusLabel } from "./availability";
import type { Form } from "./domain";
export default function GameBadges({
  species,
  form,
}: {
  species: number;
  form: Form;
}) {
  const [active, setActive] = useState<string | null>(null);
  const panelId = useId();
  const badges = getBadges(form.id);
  const chosen = badges.find((b) => b.code === active);
  const supported = badges.filter((b) => b.status === "available").length;
  const source = chosen?.entry
    ? availability.sources[chosen.entry.family]
    : null;
  return (
    <section className="availability" aria-label="Switch game availability">
      <div className="section-label">
        SWITCH GAMES{" "}
        <span>
          {supported} of {badges.length} supported
        </span>
      </div>
      <div className="game-badges">
        {badges.map((b) => (
          <button
            key={b.code}
            className={`game ${b.status}${active === b.code ? " active" : ""}`}
            aria-label={`${b.name}: ${statusLabel(b.status)}`}
            aria-expanded={active === b.code}
            aria-controls={panelId}
            title={`${b.name}: ${statusLabel(b.status)}`}
            onClick={() => setActive(active === b.code ? null : b.code)}
          >
            {b.status === "available" ? (
              <Check size={12} />
            ) : b.status === "unavailable" ? (
              <X size={12} />
            ) : (
              <CircleHelp size={12} />
            )}{" "}
            {b.code}
          </button>
        ))}
      </div>
      <p className="availability-hint">
        For this form · Tap a game for details.
      </p>
      <div id={panelId}>
        {chosen && (
          <div className={`game-detail ${chosen.status}`}>
            <div className="game-detail-title">
              <strong>{chosen.name}</strong>
              <button
                aria-label="Close game details"
                onClick={() => setActive(null)}
              >
                <X size={14} />
              </button>
            </div>
            <p className="game-support-status">
              {statusLabel(chosen.status)}{" "}
              {chosen.status === "available" && "· usable in this game"}
            </p>
            {chosen.status === "unavailable" && (
              <p className="game-explanation">
                This game does not support the selected form, including its
                recorded updates and DLC. Trading or HOME cannot add an
                unsupported form.
              </p>
            )}
            {chosen.status === "unknown" && (
              <p className="game-explanation">
                There is no verified record for this form. Missing data is not
                treated as unavailability.
              </p>
            )}
            {getNotes(species, form, chosen).map((n) => (
              <div className="game-note" key={n.title}>
                <h4>{n.title}</h4>
                <p>
                  {n.text}
                  {n.source && (
                    <>
                      {" "}
                      <a href={n.source} target="_blank" rel="noreferrer">
                        Source ↗
                      </a>
                    </>
                  )}
                </p>
              </div>
            ))}
            {source && (
              <details className="game-source">
                <summary>
                  Data & sources <ChevronDown size={12} />
                </summary>
                <p>
                  Checked {availability.checkedAt}. Game/form support from the
                  pinned PKHeX personal tables, cross-checked against PokéAPI
                  types. This is not a live connection to HOME.
                </p>
                <a href={source.url} target="_blank" rel="noreferrer">
                  Game support table ↗
                </a>
                <a href={source.mappingUrl} target="_blank" rel="noreferrer">
                  Form mapping reference ↗
                </a>
                <a
                  href="/credits/PKHeX-LICENSE.txt"
                  target="_blank"
                  rel="noreferrer"
                >
                  Source license ↗
                </a>
              </details>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
