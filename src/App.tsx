import GameBadges from "./GameBadges";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Grid2X2,
  SlidersHorizontal,
  Download,
  Upload,
  ArrowUpRight,
  Sparkles,
  RotateCcw,
  Info,
  Leaf,
  BookOpen,
  ShieldCheck,
  Settings,
  Menu,
} from "lucide-react";
import data from "./data/catalogue.json";
const INTRO_KEY = "pokemon-tracker.intro.v1";
const introSeen = () => {
  try {
    return localStorage.getItem(INTRO_KEY) === "1";
  } catch {
    // Private windows and blocked site data throw here; showing the
    // introduction again is a better failure than crashing.
    return false;
  }
};
import {
  APP_NAME,
  AUTHOR,
  DISCLAIMER,
  NAME_LEAD,
  NAME_TAIL,
  PORTFOLIO_URL,
  TAGLINE,
} from "./branding";
import {
  boxOf,
  boxRange,
  caughtCount,
  caughtIds,
  changeCaught,
  dex,
  emptyCollection,
  generations,
  matches,
  mergeCollections,
  parseCollection,
  type Collection,
  type Form,
  type Species,
} from "./domain";
import { exportCollection, loadCollection, saveCollection } from "./storage";
import {
  currentUser,
  deleteAccount,
  onAuthChange,
  reconcile,
  signIn,
  signOut,
  syncConfigured,
} from "./sync";
const catalogue = data as Species[];
const roman = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
const statNames = ["HP", "Attack", "Defense", "Sp. Atk", "Sp. Def", "Speed"];
const formName = (f: Form) =>
  f.label === "Original"
    ? "Original"
    : f.key.includes("-alola")
      ? "Alolan"
      : f.key.includes("-galar")
        ? "Galarian"
        : f.key.includes("-hisui")
          ? "Hisuian"
          : f.key.includes("-paldea")
            ? `Paldean${f.key.includes("combat") ? " · Combat breed" : f.key.includes("blaze") ? " · Blaze breed" : f.key.includes("aqua") ? " · Aqua breed" : ""}`
            : f.label;
function Sprite({
  id,
  shiny = false,
  large = false,
}: {
  id: number;
  shiny?: boolean;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [id, shiny]);
  return failed ? (
    <span className="sprite-placeholder">Image unavailable</span>
  ) : (
    <img
      draggable={false}
      className={large ? "sprite large" : "sprite"}
      src={`/sprites/${shiny ? "shiny/" : ""}${id}.png`}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}
function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "modal wide" : "modal"}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Details({
  species,
  caught,
  toggle,
  onClose,
  onSpecies,
}: {
  species: Species;
  caught: boolean;
  toggle: () => void;
  onClose: () => void;
  onSpecies: (s: Species) => void;
}) {
  const [index, setIndex] = useState(0);
  const f = species.forms[index] || species.forms[0];
  useEffect(() => setIndex(0), [species.id]);
  const relatives = catalogue.filter(
    (s) => s.id === species.from || s.from === species.id,
  );
  return (
    <Modal
      title={`${dex(species.id)} · Pokémon details`}
      onClose={onClose}
      wide
    >
      <div className="detail-body">
        <div className="detail-title">
          <div>
            <div className="eyebrow">
              GENERATION {roman[species.generation]} ·{" "}
              {generations[species.generation]}
            </div>
            <h1>{species.name}</h1>
          </div>
          <button
            className={
              caught ? "primary caught-button" : "secondary caught-button"
            }
            onClick={toggle}
          >
            {caught ? <Check size={16} /> : <span className="tiny-ball" />}
            {caught ? "Caught" : "Mark caught"}
          </button>
        </div>
        <div className="form-tabs" role="group" aria-label="Pokémon form">
          {species.forms.map((v, i) => (
            <button
              key={v.id}
              className={i === index ? "active" : ""}
              onClick={() => setIndex(i)}
            >
              {formName(v)}
            </button>
          ))}
        </div>
        <div className="detail-columns">
          <div>
            <div className="art-pair">
              <div>
                <Sprite id={f.id} large />
                <span>Regular</span>
              </div>
              <div className="shiny-art">
                <Sprite id={f.id} shiny large />
                <span>
                  <Sparkles size={13} /> Shiny
                </span>
              </div>
            </div>
            <div className="type-row">
              {f.types.map((t) => (
                <span className={`type ${t}`} key={t}>
                  {t}
                </span>
              ))}
              <span className="measure">
                {f.height} m · {f.weight} kg
              </span>
            </div>
            <GameBadges species={species.id} form={f} />
          </div>
          <div className="stats">
            <div className="section-label">
              BASE STATS{" "}
              <strong>Total {f.stats.reduce((a, b) => a + b, 0)}</strong>
            </div>
            {f.stats.map((n, i) => (
              <div className="stat" key={i}>
                <span>{statNames[i]}</span>
                <b>{n}</b>
                <div>
                  <i style={{ width: `${(n / 255) * 100}%` }} />
                </div>
              </div>
            ))}
            <div className="section-label abilities-label">ABILITIES</div>
            {f.abilities.map((a) => (
              <div className="ability" key={a.name}>
                <b>{a.name}</b>
                {a.hidden && <span>Hidden</span>}
                <p>{a.description.replace(/\[|\]|\{[^}]*\}/g, "")}</p>
              </div>
            ))}
          </div>
        </div>
        {relatives.length > 0 && (
          <section className="evolutions">
            <div className="section-label">
              EVOLUTION FAMILY <span>Species links</span>
            </div>
            <div>
              {relatives.map((s) => (
                <button key={s.id} onClick={() => onSpecies(s)}>
                  <Sprite id={s.forms[0].id} />
                  <span>
                    {s.name}
                    <small>{dex(s.id)}</small>
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          </section>
        )}
        <section className="build-note">
          <BookOpen size={21} />
          <div>
            <strong>Base stats only</strong>
            <p>
              There is no single best build. Nature, EVs, held items and moves
              depend on the game and the battle format, and change as those
              change, so a set shown without that context would be misleading.
              Anything added here would carry its game, format and review date.
            </p>
          </div>
        </section>
        <p className="source-note">
          Species and sprite data: PokéAPI. Regional forms share the species’
          caught status. Shiny art is a reference, not a separate checklist.
        </p>
      </div>
    </Modal>
  );
}
export default function App() {
  const [collection, setCollection] = useState<Collection>(emptyCollection);
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState("Loading collection…");
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const [status, setStatus] = useState<"all" | "caught" | "missing">("all");
  const [search, setSearch] = useState("");
  const [box, setBox] = useState(0);
  const [selected, setSelected] = useState(1);
  const [details, setDetails] = useState<number | null>(null);
  const [overview, setOverview] = useState(false);
  const [settings, setSettings] = useState(false);
  const [intro, setIntro] = useState(() => !introSeen());
  function closeIntro() {
    setIntro(false);
    try {
      localStorage.setItem(INTRO_KEY, "1");
    } catch {
      // Nothing to do: it will simply be offered again next time.
    }
  }
  const [account, setAccount] = useState<string | null>(null);
  const [syncState, setSyncState] = useState("");
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const [undo, setUndo] = useState<Collection | null>(null);
  const [pendingImport, setPendingImport] = useState<Collection | null>(null);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const current = useRef(collection);
  const queue = useRef(Promise.resolve());
  const revision = useRef(0);
  useEffect(() => {
    let active = true;
    loadCollection()
      .then((r) => {
        if (!active) return;
        current.current = r.collection;
        setCollection(r.collection);
        setReady(true);
        setSaveState("Saved on this device");
        if (r.notice) setNotice(r.notice);
      })
      .catch((e) => {
        if (active) {
          setError(String(e.message));
          setSaveState("Save needs attention");
        }
      });
    return () => {
      active = false;
    };
  }, []);
  // Merge with the server whenever an account appears, and again on request.
  // Local stays authoritative: this only ever commits a merge of the two, so a
  // failure here can never lose what is on this device.
  const syncNow = useRef(async (_reason: string) => {});
  syncNow.current = async (reason: string) => {
    if (!syncConfigured || !account) return;
    setSyncState(reason);
    try {
      const merged = await reconcile(current.current);
      commit(merged, false);
      setSyncState("Synced just now");
    } catch (e) {
      setSyncState(`Not synced: ${(e as Error).message}`);
    }
  };
  useEffect(() => {
    if (!syncConfigured) return;
    let active = true;
    let stop = () => {};
    currentUser().then((u) => {
      if (active) setAccount(u?.email ?? u?.id ?? null);
    });
    onAuthChange((u) => {
      if (active) setAccount(u?.email ?? u?.id ?? null);
    }).then((off) => {
      if (active) stop = off;
      else off();
    });
    return () => {
      active = false;
      stop();
    };
  }, []);
  useEffect(() => {
    if (account && ready) void syncNow.current("Syncing…");
  }, [account, ready]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  function commit(next: Collection, remember = true) {
    if (remember) setUndo(current.current);
    current.current = next;
    setCollection(next);
    setReady(true);
    setSaveState("Saving…");
    const rev = ++revision.current;
    queue.current = queue.current
      .catch(() => {})
      .then(() => saveCollection(next))
      .then(() => {
        if (rev === revision.current) {
          setSaveState("Saved on this device");
          setError("");
        }
      })
      .catch((e) => {
        setError(
          `Could not save: ${e.message}. Export a backup before closing.`,
        );
        setSaveState("Not saved");
      });
  }
  const actions = useRef({
    toggle: (id: number) => {},
    open: (id: number) => {},
  });
  actions.current = {
    toggle: (id) => {
      if (ready) commit(changeCaught(current.current, id));
    },
    open: (id) => setDetails(id),
  };
  const caught = useMemo(() => caughtIds(collection), [collection]);
  const total = caught.size;
  const filtered = useMemo(
    () =>
      catalogue.filter((s) =>
        matches(s, { generation, status, search }, caught),
      ),
    [generation, status, search, caught],
  );
  const visibleIds = useMemo(
    () => new Set(filtered.map((s) => s.id)),
    [filtered],
  );
  const boxes = useMemo(
    () => [...new Set(filtered.map((s) => boxOf(s.id)))],
    [filtered],
  );
  const activeBox = boxes.includes(box) ? box : (boxes[0] ?? 0);
  const position = boxes.indexOf(activeBox);
  useEffect(() => {
    if (
      filtered.length &&
      (!visibleIds.has(selected) || boxOf(selected) !== activeBox)
    ) {
      const first = filtered.find((s) => boxOf(s.id) === activeBox);
      if (first) setSelected(first.id);
    }
  }, [activeBox, visibleIds, filtered, selected]);
  const slots = Array.from(
    { length: 30 },
    (_, i) => catalogue[activeBox * 30 + i],
  );
  const selectedSpecies = catalogue[selected - 1];
  const selectedForm = selectedSpecies.forms[0];
  const boxTotal = slots.filter(Boolean).length;
  const boxCaught = slots.filter((s) => s && caught.has(s.id)).length;
  function changeBox(b: number) {
    setBox(b);
    const first = catalogue.find(
      (s) => boxOf(s.id) === b && visibleIds.has(s.id),
    );
    if (first) setSelected(first.id);
  }
  function openDetails(id: number) {
    setDetails(id);
  }
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppress = useRef(false);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const stopLong = () => {
    if (longPress.current) clearTimeout(longPress.current);
    longPress.current = null;
  };
  useEffect(() => () => stopLong(), []);
  async function doExport() {
    try {
      const path = await exportCollection(current.current);
      setNotice(
        path
          ? `Backup saved to ${path}`
          : "Backup export opened. Keep a copy somewhere safe.",
      );
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        setError(`Backup export failed: ${(e as Error).message}`);
    }
  }
  async function readImport(file?: File) {
    if (!file) return;
    try {
      if (file.size > 100000) throw new Error("Backup file is too large.");
      setPendingImport(parseCollection(JSON.parse(await file.text())));
    } catch (e) {
      setError((e as Error).message);
    }
    if (uploadRef.current) uploadRef.current.value = "";
  }
  return (
    <div className="app">
      <aside className={`sidebar ${menu ? "mobile-open" : ""}`}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setGeneration(0);
            setSearch("");
            setStatus("all");
            setMenu(false);
          }}
        >
          <span className="brand-mark">
            <span />
          </span>
          <span>
            {NAME_LEAD}
            <span className="brand-light">{NAME_TAIL}</span>
            <small>{TAGLINE}</small>
          </span>
        </a>
        <div className="sidebar-section">WORKSPACE</div>
        <button className="nav-item active" onClick={() => setMenu(false)}>
          <Grid2X2 size={18} /> My collection <span>01</span>
        </button>
        <button
          className="nav-item"
          onClick={() => {
            setOverview(true);
            setMenu(false);
          }}
        >
          <BookOpen size={18} /> Box overview <span>35</span>
        </button>
        <div className="sidebar-section generation-title">GENERATIONS</div>
        <nav className="generation-nav">
          <button
            className={!generation ? "active" : ""}
            onClick={() => {
              setGeneration(0);
              setMenu(false);
            }}
          >
            <span className="gen-icon all">✳</span>
            <span>All generations</span>
            <small>1,025</small>
          </button>
          {generations.slice(1).map((name, i) => (
            <button
              key={name}
              className={generation === i + 1 ? "active" : ""}
              onClick={() => {
                setGeneration(i + 1);
                setMenu(false);
              }}
            >
              <span className="gen-icon">{roman[i + 1]}</span>
              <span>{name}</span>
              <small>
                {catalogue.filter((s) => s.generation === i + 1).length}
              </small>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-note">
            <ShieldCheck size={18} />
            <div>
              {account
                ? "Synced to your account"
                : "Your collection, your device"}
              <small>
                {account
                  ? "Also saved on this device."
                  : syncConfigured
                    ? "Sign in from Settings to sync."
                    : "No account needed."}
              </small>
            </div>
          </div>
          <button
            className="nav-item"
            onClick={() => {
              setSettings(true);
              setMenu(false);
            }}
          >
            <Settings size={18} /> Settings & backups
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <main>
        <header className="topbar">
          <div>
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMenu(true)}
            >
              <Menu size={20} />
            </button>
            <span className="breadcrumb">
              Workspace <ChevronRight size={13} /> <b>My collection</b>
            </span>
          </div>
          <div className="save-indicator">
            <span
              className={saveState.startsWith("Saved") ? "dot" : "dot pending"}
            />
            {saveState}
          </div>
        </header>
        <div className="content">
          <div className="page-title">
            <div>
              <div className="eyebrow">A PLACE FOR EVERY POKÉMON</div>
              <h1>
                My collection<span className="title-dot">.</span>
              </h1>
              <p>One Pokédex. Every generation. Your journey.</p>
            </div>
            <button className="secondary export-top" onClick={doExport}>
              <Download size={16} /> Export backup
            </button>
          </div>
          {error && (
            <div role="alert" className="error-banner">
              {error}
              <button onClick={() => uploadRef.current?.click()}>
                Import backup
              </button>
            </div>
          )}
          <section className="summary">
            <div className="summary-main">
              <span className="summary-icon">
                <Leaf size={24} />
              </span>
              <div>
                <span className="section-label">POKÉMON CAUGHT</span>
                <div className="big-number">
                  {total}
                  <span>/ 1,025</span>
                </div>
              </div>
              <div className="summary-percent">
                {((total / 1025) * 100).toFixed(1)}%<small>complete</small>
              </div>
            </div>
            <div className="summary-progress">
              <div className="progress-track">
                <i
                  style={{
                    width: `${(total / 1025) * 100}%`,
                  }}
                />
              </div>
              <span>
                {1025 - total} more to discover <Sparkles size={13} />
              </span>
            </div>
            <div className="summary-stat">
              <span className="section-label">STORAGE BOXES</span>
              <strong>
                35 <small>boxes</small>
              </strong>
              <span>30 Pokémon per box</span>
            </div>
            <div className="summary-stat">
              <span className="section-label">YOUR NEXT MILESTONE</span>
              <strong>
                {Math.min(1025, Math.floor(total / 100 + 1) * 100)}{" "}
                <small>caught</small>
              </strong>
              <span>
                {total === 1025
                  ? "Your Pokédex is complete!"
                  : "Every catch counts."}
              </span>
            </div>
          </section>
          <div className="collection-toolbar">
            <div className="search-field">
              <Search size={18} />
              <input
                aria-label="Search Pokémon"
                placeholder="Search name or Pokédex number…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button aria-label="Clear search" onClick={() => setSearch("")}>
                  <X size={15} />
                </button>
              )}
            </div>
            <label className="generation-select">
              <SlidersHorizontal size={16} />
              <select
                aria-label="Generation"
                value={generation}
                onChange={(e) => setGeneration(+e.target.value)}
              >
                {generations.map((g, i) => (
                  <option value={i} key={g}>
                    {i ? `Gen ${roman[i]} · ${g}` : g}
                  </option>
                ))}
              </select>
            </label>
            <div className="segmented" aria-label="Caught filter">
              {(["all", "caught", "missing"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={status === v}
                  className={status === v ? "active" : ""}
                  onClick={() => setStatus(v)}
                >
                  {v === "all"
                    ? "All Pokémon"
                    : v === "caught"
                      ? "Caught"
                      : "Missing"}
                </button>
              ))}
            </div>
          </div>
          <div className="workspace">
            <section className="box-panel">
              <div className="box-header">
                <div className="box-heading">
                  <span className="box-icon">
                    <Grid2X2 size={20} />
                  </span>
                  <div>
                    <h2>
                      Box {String(activeBox + 1).padStart(2, "0")}{" "}
                      <span>{boxRange(activeBox)}</span>
                    </h2>
                    <p>
                      {boxCaught} of {boxTotal} caught <span>·</span>{" "}
                      {generation
                        ? generations[generation]
                        : "National Pokédex"}
                    </p>
                  </div>
                </div>
                <button className="subtle" onClick={() => setOverview(true)}>
                  <Grid2X2 size={14} /> All boxes
                </button>
              </div>
              <div
                className="box-stage"
                onScroll={() => {
                  suppress.current = true;
                  stopLong();
                }}
              >
                {filtered.length === 0 ? (
                  <div className="empty-state">
                    <Search size={32} />
                    <h3>No Pokémon found</h3>
                    <p>Try a different name or clear your filters.</p>
                    <button
                      className="secondary"
                      onClick={() => {
                        setSearch("");
                        setGeneration(0);
                        setStatus("all");
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="pokemon-grid">
                    {slots.map((s, i) =>
                      !s || !visibleIds.has(s.id) ? (
                        <div
                          className="empty-slot"
                          key={`empty-${i}`}
                          aria-label={s ? "Filtered slot" : "Unused slot"}
                        >
                          <span aria-hidden="true">·</span>
                        </div>
                      ) : (
                        <button
                          key={s.id}
                          aria-label={`${s.name}, ${dex(s.id)}, ${caught.has(s.id) ? "caught" : "not caught"}`}
                          aria-pressed={caught.has(s.id)}
                          disabled={!ready}
                          className={`pokemon-tile ${caught.has(s.id) ? "is-caught" : ""} ${selected === s.id ? "is-selected" : ""}`}
                          onFocus={() => setSelected(s.id)}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            suppress.current = false;
                            pointerStart.current = {
                              x: e.clientX,
                              y: e.clientY,
                            };
                            stopLong();
                            longPress.current = setTimeout(() => {
                              suppress.current = true;
                              setSelected(s.id);
                              openDetails(s.id);
                            }, 550);
                          }}
                          onPointerUp={stopLong}
                          onPointerLeave={stopLong}
                          onPointerCancel={() => {
                            stopLong();
                            suppress.current = true;
                          }}
                          onPointerMove={(e) => {
                            if (
                              pointerStart.current &&
                              Math.hypot(
                                e.clientX - pointerStart.current.x,
                                e.clientY - pointerStart.current.y,
                              ) > 10
                            ) {
                              stopLong();
                              suppress.current = true;
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            stopLong();
                            suppress.current = true;
                            setSelected(s.id);
                            openDetails(s.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              openDetails(s.id);
                            }
                            if (e.key === " ") {
                              e.preventDefault();
                              actions.current.toggle(s.id);
                            }
                          }}
                          onClick={(e) => {
                            stopLong();
                            setSelected(s.id);
                            if (suppress.current) {
                              suppress.current = false;
                              return;
                            }
                            if (e.ctrlKey || e.metaKey) {
                              openDetails(s.id);
                              return;
                            }
                            actions.current.toggle(s.id);
                          }}
                        >
                          <span className="tile-number">
                            {String(s.id).padStart(3, "0")}
                          </span>
                          {caught.has(s.id) && (
                            <span className="caught-check">
                              <Check size={10} />
                            </span>
                          )}
                          <Sprite id={s.forms[0].id} />
                          <span className="tile-name">{s.name}</span>
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>
              <div className="mobile-selected">
                <div>
                  <strong>{selectedSpecies.name}</strong>
                  <span>
                    {dex(selected)} ·{" "}
                    {caught.has(selected) ? "Caught" : "Not caught"}
                  </span>
                </div>
                <button
                  className="primary"
                  onClick={() => openDetails(selected)}
                >
                  Details <ArrowUpRight size={15} />
                </button>
              </div>
              <div className="box-footer">
                <button
                  className="secondary"
                  aria-label="Previous box"
                  disabled={position <= 0}
                  onClick={() => changeBox(boxes[position - 1])}
                >
                  <ChevronLeft size={16} />
                  <span>Previous</span>
                </button>
                <label>
                  <span className="sr-only">Current box</span>
                  <select
                    aria-label="Current box"
                    value={activeBox}
                    disabled={!boxes.length}
                    onChange={(e) => changeBox(+e.target.value)}
                  >
                    {boxes.map((b) => (
                      <option key={b} value={b}>
                        Box {String(b + 1).padStart(2, "0")} · {boxRange(b)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="secondary"
                  aria-label="Next box"
                  disabled={position < 0 || position === boxes.length - 1}
                  onClick={() => changeBox(boxes[position + 1])}
                >
                  <span>Next</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </section>
            <aside className="pokemon-preview">
              <div className="preview-top">
                <span className="section-label">IN FOCUS</span>
                <span className="dex-number">{dex(selected)}</span>
              </div>
              <div className="preview-art">
                <div className="orbit" />
                <Sprite id={selectedForm.id} large />
                <span
                  className={`status-pill ${caught.has(selected) ? "yes" : ""}`}
                >
                  {caught.has(selected) ? (
                    <Check size={12} />
                  ) : (
                    <span className="mini-circle" />
                  )}
                  {caught.has(selected) ? "Caught" : "Not caught yet"}
                </span>
              </div>
              <h2>{selectedSpecies.name}</h2>
              <p className="preview-generation">
                Generation {roman[selectedSpecies.generation]} ·{" "}
                {generations[selectedSpecies.generation]}
              </p>
              <div className="type-row centered">
                {selectedForm.types.map((t) => (
                  <span className={`type ${t}`} key={t}>
                    {t}
                  </span>
                ))}
              </div>
              <button
                className="primary details-button"
                onClick={() => openDetails(selected)}
              >
                View Pokémon <ArrowUpRight size={16} />
              </button>
              <div className="preview-mini">
                <span>
                  <Sparkles size={14} /> Shiny reference
                </span>
                <span>
                  {selectedSpecies.forms.length > 1
                    ? `${selectedSpecies.forms.length - 1} regional form${selectedSpecies.forms.length > 2 ? "s" : ""}`
                    : "Original form"}
                </span>
              </div>
              <GameBadges species={selectedSpecies.id} form={selectedForm} />
            </aside>
          </div>
          <div className="bottom-hint">
            <span>
              <Info size={15} /> Tap to mark caught. Hold, Ctrl+click or press
              Enter for shiny & regional forms.
            </span>
            <span className="legend">
              <i /> Missing <i className="caught" /> Caught
            </span>
          </div>
          <footer className="page-footer">
            <div className="disclaimer">
              {DISCLAIMER.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
            <div className="footer-meta">
              <span>
                {filtered.length.toLocaleString()} Pokémon in this view · Stored
                locally
              </span>
              <span>
                <a href="/privacy">Privacy</a> · Built by{" "}
                {PORTFOLIO_URL ? (
                  <a href={PORTFOLIO_URL} target="_blank" rel="noreferrer">
                    {AUTHOR}
                  </a>
                ) : (
                  AUTHOR
                )}
              </span>
            </div>
          </footer>
        </div>
      </main>
      <input
        ref={uploadRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Import collection backup"
        onChange={(e) => readImport(e.target.files?.[0])}
      />
      {notice && (
        <div className="toast" role="status">
          <Check size={16} />
          {notice}
        </div>
      )}
      {undo && (
        <button
          className="undo-button"
          onClick={() => {
            const prior = undo;
            setUndo(null);
            commit({ ...prior, updatedAt: new Date().toISOString() }, false);
            setNotice("Last collection change undone.");
          }}
        >
          <RotateCcw size={15} /> Undo last change
        </button>
      )}
      {details && (
        <Details
          species={catalogue[details - 1]}
          caught={caught.has(details)}
          toggle={() => actions.current.toggle(details)}
          onClose={() => setDetails(null)}
          onSpecies={(s) => {
            setSelected(s.id);
            setDetails(s.id);
          }}
        />
      )}
      {overview && (
        <Modal title="Your boxes" onClose={() => setOverview(false)} wide>
          <p className="modal-intro">
            Every Pokémon has a place. Jump to a box in your National Pokédex.
          </p>
          <div className="overview-grid">
            {Array.from({ length: 35 }, (_, b) => {
              const residents = catalogue.slice(b * 30, b * 30 + 30);
              const count = residents.filter((s) => caught.has(s.id)).length;
              return (
                <button
                  key={b}
                  className={b === activeBox ? "active" : ""}
                  onClick={() => {
                    setSearch("");
                    setGeneration(0);
                    setStatus("all");
                    setBox(b);
                    setSelected(b * 30 + 1);
                    setOverview(false);
                  }}
                >
                  <div>
                    <Grid2X2 size={16} />
                    <b>Box {String(b + 1).padStart(2, "0")}</b>
                    <small>
                      {count}/{residents.length}
                    </small>
                  </div>
                  <span>{boxRange(b)}</span>
                  <div className="mini-slots">
                    {Array.from({ length: 30 }, (_, i) => (
                      <i
                        className={caught.has(b * 30 + i + 1) ? "filled" : ""}
                        key={i}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </Modal>
      )}
      {intro && (
        <Modal title={`Welcome to ${APP_NAME}`} onClose={closeIntro} wide>
          <div className="intro-body">
            <p className="intro-lead">
              A living dex tracker: one slot for every species, so you can see
              at a glance what you still need and where it belongs.
            </p>
            {/* Grouped in divs so each heading stays with its text when the
                list becomes two columns. */}
            <dl className="intro-points">
              <div>
                <dt>Mark what you have caught</dt>
                <dd>
                  Tap to mark caught, tap again to clear. Undo if you slip, or
                  press Space from the keyboard.
                </dd>
              </div>
              <div>
                <dt>Boxes match your game</dt>
                <dd>
                  All 1,025 species in National Pokédex order across 35 boxes of
                  30, the same layout as Pokémon HOME.
                </dd>
              </div>
              <div>
                <dt>Look closer</dt>
                <dd>
                  Hold, Ctrl+click, press Enter or use Details for stats,
                  abilities, evolutions and shiny art. Regional forms live there
                  too.
                </dd>
              </div>
              <div>
                <dt>Switch game badges</dt>
                <dd>
                  Which Switch games support each form. Supported means the game
                  knows that Pokémon, not that you can catch it there.
                </dd>
              </div>
              <div>
                <dt>Find things quickly</dt>
                <dd>
                  Search by name or number, and filter by generation or by
                  caught and missing.
                </dd>
              </div>
              <div>
                <dt>Your collection stays yours</dt>
                <dd>
                  {syncConfigured ? (
                    <>
                      Saved on this device and works offline. Sign in from
                      Settings to sync it across your devices, or stay local and
                      export a backup instead. See the{" "}
                      <a href="/privacy" target="_blank" rel="noreferrer">
                        privacy policy
                      </a>
                      .
                    </>
                  ) : (
                    <>
                      Saved on this device, with no account needed. Export a
                      backup from Settings to move it elsewhere. It all works
                      offline.
                    </>
                  )}
                </dd>
              </div>
            </dl>
            <div className="intro-foot">
              <p className="source-note">
                {APP_NAME} is unofficial and not associated with Nintendo,
                Creatures Inc., GAME FREAK or The Pokémon Company.
              </p>
              <button className="primary" onClick={closeIntro}>
                Start collecting
              </button>
            </div>
          </div>
        </Modal>
      )}
      {settings && (
        <Modal title="Settings & backups" onClose={() => setSettings(false)}>
          <div className="settings-body">
            <ShieldCheck size={34} />
            <h3>Keep your collection safe</h3>
            <p>
              {syncConfigured
                ? account
                  ? "Your progress is saved on this device and synced to your account."
                  : "Your progress is saved on this device. Sign in to sync it across devices, or export a backup to move it yourself."
                : "Your progress is saved on this device. Export a backup to transfer it to another device. Automatic sync is not enabled."}
            </p>
            <button
              className="secondary"
              onClick={() => {
                setSettings(false);
                setIntro(true);
              }}
            >
              <Info size={17} /> Show the introduction again
            </button>
            <button className="primary" onClick={doExport}>
              <Download size={17} /> Export collection
            </button>
            <button
              className="secondary"
              onClick={() => uploadRef.current?.click()}
            >
              <Upload size={17} /> Import a backup
            </button>
            <hr />
            {syncConfigured && (
              <div className="sync-panel">
                {account ? (
                  <>
                    <p>
                      Signed in as <b>{account}</b>. Your collection syncs to
                      your other devices.
                    </p>
                    {syncState && <p className="micro">{syncState}</p>}
                    <button
                      className="secondary"
                      onClick={() => void syncNow.current("Syncing…")}
                    >
                      Sync now
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        void signOut();
                        setSyncState("");
                      }}
                    >
                      Sign out
                    </button>
                    <button
                      className="danger"
                      onClick={() => {
                        setSettings(false);
                        setDeleteConfirm(true);
                      }}
                    >
                      Delete account…
                    </button>
                  </>
                ) : (
                  <>
                    <p>
                      Sign in to use the same collection on another device.
                      Optional: everything works without an account. See the{" "}
                      <a href="/privacy" target="_blank" rel="noreferrer">
                        privacy policy
                      </a>{" "}
                      for what signing in stores.
                    </p>
                    <button
                      className="secondary"
                      onClick={() => void signIn("github")}
                    >
                      Continue with GitHub
                    </button>
                    <button
                      className="secondary"
                      onClick={() => void signIn("google")}
                    >
                      Continue with Google
                    </button>
                  </>
                )}
              </div>
            )}
            <h3>About this first build</h3>
            <p>
              All 1,025 species, regional references, stats, and normal/shiny
              sprites are bundled for offline use. Switch compatibility is
              sourced per form; recommended builds are still being prepared.
              Pokémon and artwork belong to their respective owners; data and
              sprites are provided by PokéAPI.
            </p>
            <hr />
            <button className="danger" onClick={() => setResetConfirm(true)}>
              Reset collection…
            </button>
          </div>
        </Modal>
      )}
      {pendingImport && (
        <Modal title="Import collection" onClose={() => setPendingImport(null)}>
          <div className="settings-body">
            <p>
              This backup contains{" "}
              <strong>{caughtCount(pendingImport)} caught Pokémon</strong>. Your
              current collection has {total}.
            </p>
            <p>
              Merge keeps Pokémon caught in either collection. Replace uses only
              the backup.
            </p>
            <button
              className="primary"
              onClick={() => {
                commit(mergeCollections(current.current, pendingImport));
                setPendingImport(null);
                setNotice("Backup merged.");
              }}
            >
              Merge collections
            </button>
            <button
              className="secondary"
              onClick={() => {
                commit({
                  ...pendingImport,
                  updatedAt: new Date().toISOString(),
                });
                setPendingImport(null);
                setNotice("Collection replaced from backup.");
              }}
            >
              Replace current collection
            </button>
          </div>
        </Modal>
      )}
      {deleteConfirm && (
        <Modal
          title="Delete your account?"
          onClose={() => setDeleteConfirm(false)}
        >
          <div className="settings-body">
            <p>
              This permanently deletes your account and the collection stored on
              the server. It cannot be undone.
            </p>
            <p>
              The copy on this device is <b>not</b> deleted, and you can keep
              using {APP_NAME} without an account. Export a backup first if you
              want a copy you control.
            </p>
            <button className="secondary" onClick={doExport}>
              <Download size={17} /> Export collection first
            </button>
            <button
              className="danger"
              onClick={async () => {
                setDeleteConfirm(false);
                setSyncState("Deleting…");
                try {
                  await deleteAccount();
                  setAccount(null);
                  setSyncState("");
                  setNotice(
                    "Account deleted. Your collection is still on this device.",
                  );
                } catch (e) {
                  // Leaving this on "Deleting…" made a failure look like a hang.
                  setSyncState("");
                  setSettings(true);
                  setError(
                    `Could not delete the account: ${(e as Error).message}`,
                  );
                }
              }}
            >
              Delete account and synced data
            </button>
            <button
              className="secondary"
              onClick={() => setDeleteConfirm(false)}
            >
              Keep my account
            </button>
          </div>
        </Modal>
      )}
      {resetConfirm && (
        <Modal
          title="Reset your collection?"
          onClose={() => setResetConfirm(false)}
        >
          <div className="settings-body">
            <p>
              This will mark all {total} caught Pokémon as missing on this
              device. Export a backup first if you want to keep your progress.
            </p>
            <button
              className="danger"
              onClick={() => {
                commit(emptyCollection());
                setResetConfirm(false);
                setNotice("Collection reset. You can undo this change.");
              }}
            >
              Reset all caught Pokémon
            </button>
            <button
              className="secondary"
              onClick={() => setResetConfirm(false)}
            >
              Keep my collection
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
