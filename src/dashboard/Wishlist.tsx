import { useState } from "react";
import {
  ExternalLink,
  SlidersHorizontal,
  Pencil,
  Link2,
  Bell,
} from "lucide-react";
import { api } from "./model";
import { Modal, IconButton } from "./ui";
type Price = { amount: number; currency: string; at: string };
type Item = {
  id: string;
  url: string;
  title: string;
  variant: string;
  retailer: string;
  image: string;
  manualPrice?: number;
  currency?: string;
  history: Price[];
  status: string;
  size?: string;
  linkKind?: "collection" | "search";
  baseline?: { amount: number; currency: string; date: string };
  offers?: { model: string; url: string }[];
  models?: string[];
  targetNote?: string;
};
export type WishData = {
  items: Item[];
  alerts: {
    id: string;
    title: string;
    url: string;
    price: number;
    previous: number;
    currency: string;
  }[];
  email: string;
  emailEnabled: boolean;
  actionAt: string | null;
  cronAt: string | null;
  emailAt: string | null;
};
const money = (n: number, c: string) =>
  new Intl.NumberFormat("en-MT", { style: "currency", currency: c }).format(n);
const stamp = (v: string | null) =>
  v
    ? new Date(v).toLocaleString("en-GB", { timeZone: "Europe/Malta" })
    : "Awaiting first check";
export function Wishlist({
  data,
  refresh,
  onError,
  emailConfigured,
}: {
  data: WishData;
  refresh: () => Promise<void>;
  onError: (e: unknown) => void;
  emailConfigured: boolean;
}) {
  const [url, setUrl] = useState(""),
    [id, open] = useState(""),
    [settings, setSettings] = useState(false),
    [secret, setSecret] = useState(""),
    [busy, setBusy] = useState(false);
  const item = data.items.find((i) => i.id === id);
  async function act(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="narrow">
      <div className="page-title">
        <h1>Wishlist</h1>
        <button onClick={() => setSettings(true)}>
          <SlidersHorizontal />
          Connections
        </button>
      </div>
      <form
        className="quick"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            const r = await api("add", { url }, "/api/dashboard-wishlist");
            await refresh();
            setUrl("");
            open(r.id);
          });
        }}
      >
        <Link2 size={17} />
        <input
          aria-label="Product link"
          type="url"
          required
          placeholder="Paste a product link"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button disabled={busy}>{busy ? "Saving…" : "Save link"}</button>
      </form>
      {!!data.alerts.length && (
        <div className="alerts">
          <h2>
            <Bell size={16} />
            Price drops
          </h2>
          {data.alerts.map((a) => (
            <a key={a.id} href={a.url} target="_blank" rel="noreferrer">
              {a.title} <s>{money(a.previous, a.currency)}</s>{" "}
              {money(a.price, a.currency)} <ExternalLink size={14} />
            </a>
          ))}
        </div>
      )}
      {data.items.map((i) => {
        const price = i.history.at(-1);
        return (
          <div className="wish-row" key={i.id}>
            {i.image && (
              <img
                src={i.image}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="grow">
              <small>
                {[i.retailer, i.status].filter(Boolean).join(" · ")}
              </small>
              {i.url ? (
                <a target="_blank" rel="noreferrer" href={i.url}>
                  {i.title || i.retailer} <ExternalLink size={13} />
                </a>
              ) : (
                <span>{i.title}</span>
              )}
              {i.size && <small>Size {i.size}</small>}
              {i.variant && <small>{i.variant}</small>}
            </div>
            <span>
              {price
                ? money(price.amount, price.currency)
                : i.manualPrice
                  ? money(i.manualPrice, i.currency || "EUR")
                  : i.baseline
                    ? money(i.baseline.amount, i.baseline.currency)
                    : ""}
            </span>
            <IconButton label="Edit item" onClick={() => open(i.id)}>
              <Pencil />
            </IconButton>
          </div>
        );
      })}
      {!data.items.length && <p className="empty">No saved products.</p>}
      {item && (
        <Modal title="Wishlist item" close={() => open("")}>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              const fields = Object.fromEntries(new FormData(e.currentTarget));
              void act(async () => {
                await api("details", { id, ...fields });
                await refresh();
                open("");
              });
            }}
          >
            {item.url && (
              <a href={item.url} target="_blank" rel="noreferrer">
                Open {item.linkKind || "product"} <ExternalLink size={14} />
              </a>
            )}
            {(!item.url || item.linkKind) && (
              <label>
                Product link
                <input
                  type="url"
                  name="url"
                  defaultValue={item.url}
                  placeholder="https://"
                />
              </label>
            )}
            {item.size && <small>Size {item.size}</small>}
            {item.baseline && (
              <small>
                Saved baseline ·{" "}
                {money(item.baseline.amount, item.baseline.currency)} ·{" "}
                {item.baseline.date}
              </small>
            )}
            {item.targetNote && <p>{item.targetNote}</p>}
            {item.models?.length && <p>{item.models.join(" · ")}</p>}
            {!!item.offers?.length && (
              <details>
                <summary>Saved offers ({item.offers.length})</summary>
                {item.offers.map((offer) => (
                  <p key={offer.url}>
                    <a href={offer.url} target="_blank" rel="noreferrer">
                      {offer.model} · {new URL(offer.url).hostname}
                    </a>
                  </p>
                ))}
              </details>
            )}
            {(["title", "retailer", "variant", "image"] as const).map(
              (k, index) => (
                <label key={k}>
                  {
                    ["Product name", "Retailer", "Variant / SKU", "Image URL"][
                      index
                    ]
                  }
                  <input
                    name={k}
                    type={k === "image" ? "url" : "text"}
                    defaultValue={item[k]}
                  />
                </label>
              ),
            )}
            <div className="pair">
              <label>
                Manual price
                <input
                  type="number"
                  step=".01"
                  min=".01"
                  name="manualPrice"
                  defaultValue={item.manualPrice || ""}
                />
              </label>
              <label>
                Currency
                <input
                  name="currency"
                  defaultValue={item.currency || "EUR"}
                  required
                  pattern="[A-Z]{3}"
                />
              </label>
            </div>
            {!!item.history.length && (
              <details>
                <summary>Price history</summary>
                {item.history
                  .slice()
                  .reverse()
                  .map((p) => (
                    <p key={p.at}>
                      {stamp(p.at)} · {money(p.amount, p.currency)}
                    </p>
                  ))}
              </details>
            )}
            <footer>
              <button
                type="button"
                disabled={busy || !item.url || !!item.linkKind}
                onClick={() =>
                  act(async () => {
                    await api("check", { id });
                    await refresh();
                  })
                }
              >
                Check price
              </button>
              <button className="primary" disabled={busy}>
                Save details
              </button>
            </footer>
          </form>
        </Modal>
      )}
      {settings && (
        <Modal
          title="Wishlist connections"
          close={() => {
            setSettings(false);
            setSecret("");
          }}
        >
          <section className="connections">
            <h3>Daily price checks</h3>
            <p>
              {data.cronAt
                ? "Last run " + stamp(data.cronAt)
                : "Scheduled for 06:15 UTC. Awaiting first run."}
            </p>
            <h3>ChatGPT action</h3>
            <p>
              {data.actionAt
                ? "Last external add " + stamp(data.actionAt)
                : "Awaiting first external add."}
            </p>
            <p>
              In your custom GPT, add an action and import{" "}
              <a
                href="/dashboard/wishlist-action.json"
                target="_blank"
                rel="noreferrer"
              >
                this schema
              </a>
              . Choose API key and Bearer authentication, then enter the key
              below and test a product link.
            </p>
            <button
              disabled={busy}
              onClick={() =>
                act(async () => {
                  const r = await api("integration", {});
                  setSecret(r.key);
                  await refresh();
                })
              }
            >
              {secret ? "Replace key" : "Generate a new key"}
            </button>
            {secret && (
              <label>
                New key
                <input
                  readOnly
                  value={secret}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            )}
            <small>Generating a key replaces the previous one.</small>
            <h3>Email alerts</h3>
            <p>
              {data.emailAt
                ? "Last accepted by email provider " + stamp(data.emailAt)
                : emailConfigured
                  ? "Provider configured. Awaiting first delivery."
                  : "Set RESEND_API_KEY and DASHBOARD_MAIL_FROM on the Vercel project using a verified Resend sender, then redeploy."}
            </p>
            <form
              className="fields"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void act(async () => {
                  await api("email", {
                    email: f.get("email"),
                    enabled: f.has("enabled"),
                  });
                  await refresh();
                  setSettings(false);
                });
              }}
            >
              <label>
                Recipient
                <input name="email" type="email" defaultValue={data.email} />
              </label>
              <label className="inline">
                <input
                  name="enabled"
                  type="checkbox"
                  defaultChecked={data.emailEnabled}
                />
                Email me new drops
              </label>
              <button disabled={busy}>Save preference</button>
            </form>
          </section>
        </Modal>
      )}
    </section>
  );
}
