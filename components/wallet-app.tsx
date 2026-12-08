"use client";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  Heart,
  HeartHandshake,
  LogOut,
  MoonStar,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Wallet as WalletIcon,
} from "lucide-react";
import { DISCLAIMER, formatUnits, initials, parseUnits } from "@/lib/units";
import type { Snapshot, Wallet } from "@/lib/types";

async function request(path: string, body?: object) {
  const response = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(data.error || "Something went wrong. Please try again."),
      { status: response.status },
    );
  return data;
}
function ThemeToggle() {
  return (
    <button
      className="glossy quiet icon-button theme-toggle"
      aria-label="Toggle dark mode"
      onClick={() => {
        const theme =
          document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = theme;
        try {
          localStorage.setItem("htw-theme", theme);
        } catch {
          /* Theme still works without storage. */
        }
      }}
    >
      <MoonStar className="moon-icon" size={20} />
      <Sun className="sun-icon" size={20} />
    </button>
  );
}
function UnitNumber({ value }: { value: string }) {
  const groups = formatUnits(value).split(",");
  return groups.map((group, index) => (
    <span className="number-group" key={index}>
      {group}
      {index < groups.length - 1 ? "," : ""}
      <wbr />
    </span>
  ));
}
function Brand({ small = false }: { small?: boolean }) {
  return (
    <Link
      className={`brand ${small ? "small-brand" : ""}`}
      href="/"
      aria-label="Humanitarian Treasury Wallet home"
    >
      <span className="brand-icon">
        <HeartHandshake size={27} strokeWidth={2.2} />
      </span>
      <span>
        Humanitarian<span className="brand-sub">TREASURY WALLET</span>
      </span>
    </Link>
  );
}
function Disclaimer() {
  return (
    <p className="disclaimer">
      <ShieldCheck size={17} aria-hidden="true" />
      <span>{DISCLAIMER}</span>
    </p>
  );
}
function InlineError({ message, id }: { message: string; id?: string }) {
  return message ? (
    <p id={id} role="alert" className="inline-error">
      {message}
    </p>
  ) : null;
}
function Toast({ message }: { message: string }) {
  return message ? (
    <div role="status" className="toast">
      <span>
        <Check size={18} aria-hidden="true" />
      </span>
      {message}
    </div>
  ) : null;
}
function Avatar({ wallet, size = "" }: { wallet: Wallet; size?: string }) {
  return (
    <span
      className={`avatar ${size}`}
      style={{ "--avatar-color": wallet.color } as CSSProperties}
    >
      {initials(wallet.full_name)}
    </span>
  );
}
function Login({
  onLogin,
  initialError,
}: {
  onLogin: () => Promise<void>;
  initialError: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await request("login", {
        fullName: form.get("fullName"),
        dob: form.get("dob"),
      });
      await onLogin();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-shell">
      <header className="login-header">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="login-main">
        <section className="login-story" aria-label="Welcome">
          <span className="eyebrow">
            <span className="tiny-dot" /> A WALLET FOR EVERYONE
          </span>
          <h1>
            Your people.
            <br />
            Your <span>play units.</span>
          </h1>
          <p>
            One shared treasury. A wallet of your own.
            <br />
            Send a little something, just for the joy of it.
          </p>
          <div className="wallet-illustration" aria-hidden="true">
            <span className="float-spark spark-one">✦</span>
            <span className="float-spark spark-two">✦</span>
            <div className="illustration-card">
              <span className="illustration-top">
                <HeartHandshake size={23} /> YOUR PLAY WALLET{" "}
                <Sparkles size={20} />
              </span>
              <span className="illustration-label">A little possibility</span>
              <strong>
                1,000,000<span>play units</span>
              </strong>
              <span className="illustration-bottom">
                <span className="mini-dot" /> MADE TO BE SHARED{" "}
                <ArrowUpRight size={24} />
              </span>
            </div>
            <div className="coin coin-yellow">
              <Heart fill="currentColor" size={36} />
            </div>
            <div className="coin coin-blue">
              <Plus size={32} />
            </div>
            <div className="sent-sticker">
              <span className="sticker-check">
                <Check size={18} />
              </span>
              <div>
                A little kindness sent<span>100 play units, a big smile.</span>
              </div>
            </div>
          </div>
          <div className="story-note">
            <Users size={19} />
            <span>Built around people. Powered by sharing.</span>
          </div>
        </section>
        <section className="card login-card">
          <span className="login-wave" aria-hidden="true">
            ✌
          </span>
          <span className="eyebrow muted">COME ON IN</span>
          <h2>Your wallet awaits.</h2>
          <p>
            New here? We’ll make you a wallet.
            <br />
            Already a member? Welcome back.
          </p>
          <form onSubmit={submit}>
            <label htmlFor="fullName">Full name</label>
            <input
              id="fullName"
              name="fullName"
              autoComplete="name"
              placeholder="The name you go by"
              maxLength={100}
              required
              aria-describedby="login-error"
            />
            <label htmlFor="dob">Date of birth</label>
            <input
              id="dob"
              name="dob"
              type="date"
              autoComplete="bday"
              min="1900-01-01"
              max={new Date().toISOString().slice(0, 10)}
              required
              aria-describedby="dob-note login-error"
            />
            <span className="field-hint" id="dob-note">
              Your birthday helps you find your wallet again.
            </span>
            <InlineError message={error || initialError} id="login-error" />
            <button className="glossy pink full-width" disabled={busy}>
              {busy ? "Opening your wallet…" : "Enter wallet"}
              <ArrowRight size={20} />
            </button>
          </form>
          <div className="login-fineprint">
            <ShieldCheck size={17} />
            <span>Your birthday is stored as a salted hash.</span>
          </div>
          <Disclaimer />
        </section>
      </main>
      <footer className="login-footer">
        <span>A shared treasury. A brighter little community.</span>
        <span>100% play. Always.</span>
      </footer>
    </div>
  );
}

export default function WalletApp() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshError, setRefreshError] = useState("");
  const [toast, setToast] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++sequence.current;
    try {
      const data = await request("wallet");
      if (seq === sequence.current) {
        setSnapshot(data);
        setRefreshError("");
        return true;
      }
    } catch (e) {
      if (seq === sequence.current) {
        if ((e as Error & { status: number }).status === 401) {
          setSnapshot(null);
          setRefreshError("");
        } else setRefreshError((e as Error).message);
      }
    } finally {
      if (seq === sequence.current) setLoading(false);
    }
    return false;
  }, []);
  // refresh updates state only after awaiting a network request.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);
  const signedIn = snapshot !== null;
  useEffect(() => {
    if (!signedIn) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5000);
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [signedIn, refresh]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(id);
  }, [toast]);
  async function success(message: string) {
    setToast(message);
    await refresh();
  }
  async function afterLogin() {
    if (await refresh()) setToast("Wallet opened.");
  }
  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await request("logout", {});
      ++sequence.current;
      setSnapshot(null);
      setRefreshError("");
      setToast("Signed out.");
    } catch (e) {
      setLogoutError((e as Error).message);
    } finally {
      setLoggingOut(false);
    }
  }
  if (loading)
    return (
      <main className="loading-screen">
        <span className="brand-icon">
          <HeartHandshake size={30} />
        </span>
        <h1>Opening good things…</h1>
        <p>Getting your wallet ready.</p>
      </main>
    );
  if (!snapshot)
    return (
      <>
        <Login onLogin={afterLogin} initialError={refreshError} />
        <Toast message={toast} />
      </>
    );
  const me = snapshot.wallets.find((w) => w.id === snapshot.me);
  if (!me)
    return (
      <main className="error-page">
        <p>Your wallet could not be found.</p>
        <button className="glossy pink" onClick={() => void logout()}>
          Return to login
        </button>
        <InlineError message={logoutError} />
      </main>
    );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand small />
        <div className="sidebar-caption">YOUR LITTLE CORNER</div>
        <nav aria-label="Main navigation">
          <a href="#overview" className="nav-item active">
            <WalletIcon size={21} />
            My wallet
            <span className="nav-dot" />
          </a>
          <a href="#community" className="nav-item">
            <Users size={21} />
            The community
          </a>
          <a href="#activity" className="nav-item">
            <ArrowUpRight size={21} />
            Activity
          </a>
        </nav>
        <div className="sidebar-note">
          <span className="note-icon">
            <Heart size={24} />
          </span>
          <h3>
            Good things
            <br />
            go around.
          </h3>
          <p>Play units are here to be shared. Make someone’s day.</p>
          <span className="note-spark">✦</span>
        </div>
        <div className="sidebar-bottom">
          <span>
            <ShieldCheck size={17} /> Play units. Real connection.
          </span>
          <span>Humanitarian Treasury Wallet</span>
        </div>
      </aside>
      <div className="main-area">
        <header className="app-header">
          <div className="mobile-brand">
            <Brand small />
          </div>
          <span className="desktop-header-label">
            Your wallet, with a little more heart.
          </span>
          <div className="header-actions">
            <ThemeToggle />
            <button
              className="glossy quiet signout"
              aria-label="Sign out"
              onClick={() => void logout()}
              disabled={loggingOut}
            >
              <LogOut size={17} />
              <span>{loggingOut ? "Leaving…" : "Sign out"}</span>
            </button>
          </div>
        </header>
        <main className="dashboard" id="overview">
          <div className="page-heading">
            <div>
              <span className="eyebrow muted">
                A LITTLE PLAY. A LOT TO SHARE.
              </span>
              <h1>
                Hello, {me.full_name.split(" ")[0]}
                <span className="hello-dot">.</span>
              </h1>
              <p>Here’s what’s happening in your corner of the community.</p>
            </div>
            <span className="live-pill">
              <span /> Updates every 5s
            </span>
          </div>
          <InlineError message={logoutError} />
          <InlineError message={refreshError} />
          <div
            className={`balance-grid ${me.is_admin ? "" : "member-balance-grid"}`}
          >
            {me.is_admin && snapshot.treasury !== null && (
              <section className="treasury-card">
                <div className="card-label">
                  <span className="card-icon">
                    <HeartHandshake size={23} />
                  </span>
                  <span>Humanitarian Treasury</span>
                  <span className="small-badge treasury-tag">
                    SHARED BY ALL
                  </span>
                </div>
                <div className="treasury-body">
                  <span className="balance-label">A world of possibility</span>
                  <strong className="treasury-number">
                    <UnitNumber value={snapshot.treasury} />
                  </strong>
                  <span className="units-caption">play units remaining</span>
                </div>
                <div className="treasury-bottom">
                  <span>
                    <span className="treasury-dot" /> From one treasury to
                    everyone.
                  </span>
                  <Sparkles size={22} />
                </div>
                <div className="treasury-orb" aria-hidden="true" />
              </section>
            )}
            <section className="card personal-card">
              <div className="personal-top">
                <span className="balance-icon">
                  <WalletIcon size={23} />
                </span>
                <span
                  className={`small-badge ${me.is_admin ? "admin-badge" : "member-badge"}`}
                >
                  {me.is_admin ? "ADMIN" : "MEMBER"}
                </span>
              </div>
              <span className="balance-label">Your available balance</span>
              <strong className="personal-number">
                <UnitNumber value={me.balance} />
              </strong>
              <span className="units-caption">play units, ready to share</span>
              <div className="personal-bottom">
                <Avatar wallet={me} size="avatar-small" />
                <span>{me.full_name}</span>
                <span className="personal-spark">✦</span>
              </div>
            </section>
          </div>
          <Disclaimer />
          <div
            className={`actions-grid ${me.is_admin ? "" : "member-actions-grid"}`}
          >
            {me.is_admin && (
              <ReleasePanel
                count={snapshot.wallets.length}
                treasury={snapshot.treasury || "0"}
                onSuccess={success}
              />
            )}
            <SendPanel me={me} wallets={snapshot.wallets} onSuccess={success} />
          </div>
          <div className="details-grid">
            <section className="card community-card" id="community">
              <div className="section-heading">
                <div>
                  <span className="eyebrow muted">BETTER TOGETHER</span>
                  <h2>
                    The community
                    <span className="count-badge">
                      {snapshot.wallets.length}
                    </span>
                  </h2>
                </div>
                <Users size={22} className="muted-icon" />
              </div>
              <p className="section-description">
                A little circle of people. A lot of possibility.
              </p>
              <div className="wallet-list">
                {snapshot.wallets.map((w) => (
                  <div className="wallet-row" key={w.id}>
                    <Avatar wallet={w} />
                    <div className="wallet-person">
                      <strong>{w.full_name}</strong>
                      <span>
                        {w.is_admin ? "Admin" : "Member"}
                        {w.id === me.id && <span className="you-tag">You</span>}
                      </span>
                    </div>
                    <div className="wallet-amount">
                      <strong>{formatUnits(w.balance)}</strong>
                      <span>play units</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="card activity-card" id="activity">
              <div className="section-heading">
                <div>
                  <span className="eyebrow muted">THE LATEST GOOD THINGS</span>
                  <h2>Activity</h2>
                </div>
                <span className="feed-dot" />
              </div>
              <p className="section-description">
                All the sharing, as it happens.
              </p>
              <div className="activity-list">
                {snapshot.activity.length ? (
                  snapshot.activity.map((a) => (
                    <div className="activity-row" key={a.id}>
                      <span className={`activity-icon ${a.type}`}>
                        {a.type === "opened" ? (
                          <Plus size={18} />
                        ) : a.type === "release" ? (
                          <Sparkles size={18} />
                        ) : (
                          <ArrowUpRight size={18} />
                        )}
                      </span>
                      <div className="activity-copy">
                        <strong>{a.text}</strong>
                        <time dateTime={a.created_at}>
                          {new Date(a.created_at).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      {a.type !== "opened" && (
                        <span
                          className={`activity-amount ${a.type === "release" ? "positive" : ""}`}
                        >
                          {a.type === "release" ? "+" : ""}
                          {formatUnits(a.amount)}
                          <span>
                            {a.type === "release"
                              ? "each wallet"
                              : "play units"}
                          </span>
                        </span>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    <Heart size={26} />
                    <p>No activity yet. Good things start here.</p>
                  </div>
                )}
              </div>
            </section>
          </div>
          <footer className="dashboard-footer">
            <span>
              <Heart size={14} /> Made for a little more sharing.
            </span>
            <span>Play units only · No cash value</span>
          </footer>
        </main>
      </div>
      <Toast message={toast} />
    </div>
  );
}

function ReleasePanel({
  count,
  treasury,
  onSuccess,
}: {
  count: number;
  treasury: string;
  onSuccess: (message: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  let preview: { each: bigint; total: bigint } | null = null;
  try {
    const each = parseUnits(amount);
    preview = { each, total: each * BigInt(count) };
  } catch {
    /* Preview appears only for a valid whole amount. */
  }
  const insufficient = preview !== null && preview.total > BigInt(treasury);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const value = parseUnits(amount).toString();
      await request("release", { amount: value });
      setAmount("");
      await onSuccess("A little more for everyone. Units released!");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card action-card release-panel">
      <div className="section-heading">
        <span className="panel-icon purple-icon">
          <Sparkles size={22} />
        </span>
        <span className="small-badge soft-purple">ADMIN PERK</span>
      </div>
      <h2>Release from the Treasury</h2>
      <p className="section-description">
        One small release. Something for everyone.
      </p>
      <form onSubmit={submit}>
        <label htmlFor="release-amount">Play units per wallet</label>
        <div className="amount-field">
          <input
            id="release-amount"
            inputMode="numeric"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            maxLength={40}
            required
            aria-describedby="release-preview release-error"
          />
          <span>units</span>
        </div>
        <div className="quick-chips" aria-label="Quick release amounts">
          {[
            ["1", "1"],
            ["100", "100"],
            ["1000000", "1 million"],
            ["1000000000", "1 billion"],
          ].map(([value, label]) => (
            <button
              className={`glossy chip ${amount === value ? "selected" : ""}`}
              type="button"
              key={value}
              onClick={() => {
                setAmount(value);
                setError("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className="release-preview"
          id="release-preview"
          aria-live="polite"
        >
          <Users size={19} />
          <span>
            {preview ? (
              <>
                Each of {count} wallets gets{" "}
                <strong>{formatUnits(preview.each)}</strong> units. The Treasury
                goes down by{" "}
                <strong>
                  {formatUnits(preview.each)} × {count} ={" "}
                  {formatUnits(preview.total)}
                </strong>{" "}
                units.
              </>
            ) : (
              <>
                A little for each of our <strong>{count}</strong> wallets.
                Choose an amount to see the total.
              </>
            )}
          </span>
        </div>
        <InlineError
          id="release-error"
          message={
            error || (insufficient ? "Not enough units in the Treasury." : "")
          }
        />
        <button
          className="glossy purple full-width"
          disabled={busy || insufficient}
        >
          {busy ? "Sharing the good things…" : "Release to everyone"}
          <Sparkles size={18} />
        </button>
      </form>
    </section>
  );
}
function SendPanel({
  me,
  wallets,
  onSuccess,
}: {
  me: Wallet;
  wallets: Wallet[];
  onSuccess: (message: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [toId, setToId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const recipients = wallets.filter((w) => w.id !== me.id);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const value = parseUnits(amount).toString();
      await request("send", { toId, amount: value });
      setAmount("");
      await onSuccess("Sent! A little good is on its way.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card action-card send-panel">
      <div className="section-heading">
        <span className="panel-icon pink-icon">
          <Send size={22} />
        </span>
        <span className="send-doodle" aria-hidden="true">
          <ArrowUpRight size={40} />
        </span>
      </div>
      <h2>Send units</h2>
      <p className="section-description">Pass a little good along.</p>
      <form onSubmit={submit}>
        <label htmlFor="recipient">To someone in the community</label>
        <div className="select-wrap">
          <select
            id="recipient"
            value={toId}
            onChange={(e) => setToId(e.target.value)}
            required
            disabled={!recipients.length}
          >
            <option value="">
              {recipients.length
                ? "Choose a member"
                : "Your community is just getting started"}
            </option>
            {recipients.map((w) => (
              <option key={w.id} value={w.id}>
                {w.full_name}
              </option>
            ))}
          </select>
          <ChevronDown size={17} />
        </div>
        <label htmlFor="send-amount">How many play units?</label>
        <div className="amount-field">
          <input
            id="send-amount"
            inputMode="numeric"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            maxLength={40}
            required
            aria-describedby="send-hint send-error"
          />
          <span>units</span>
        </div>
        <p className="send-hint" id="send-hint">
          <WalletIcon size={15} />
          <span>{formatUnits(me.balance)} play units available</span>
        </p>
        <InlineError id="send-error" message={error} />
        <button
          className="glossy pink full-width"
          disabled={busy || !recipients.length}
        >
          {busy ? "Sending a little good…" : "Send units"}
          <ArrowUpRight size={20} />
        </button>
        {!recipients.length && (
          <p className="field-hint empty-recipient">
            <CircleHelp size={14} /> Another member can join from the login
            screen.
          </p>
        )}
      </form>
    </section>
  );
}
