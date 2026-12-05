import https from "node:https";
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { load } from "cheerio";
import { randomUUID } from "node:crypto";
import { problem } from "./db.js";

export function productUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw problem(400, "Enter a complete product URL.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.href.length > 2500
  )
    throw problem(400, "Use a secure HTTPS product link.");
  for (const key of [...url.searchParams.keys()])
    if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  return url.href;
}
async function htmlAt(input, hops = 0) {
  const url = new URL(productUrl(input));
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = await lookup(host, { all: true });
  if (
    !addresses.length ||
    addresses.some((a) => ipaddr.process(a.address).range() !== "unicast")
  )
    throw Error("Unsupported address");
  const response = await new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        agent: false,
        signal: AbortSignal.timeout(6000),
        lookup: (_name, options, cb) =>
          options.all
            ? cb(null, [addresses[0]])
            : cb(null, addresses[0].address, addresses[0].family),
        headers: {
          Accept: "text/html",
          "Accept-Language": "en-MT,en;q=0.8",
          "User-Agent": "DashboardWishlist/1.0",
        },
      },
      resolve,
    );
    req.on("error", reject);
  });
  if (
    [301, 302, 303, 307, 308].includes(response.statusCode) &&
    hops < 3 &&
    response.headers.location
  ) {
    response.destroy();
    return htmlAt(new URL(response.headers.location, url).href, hops + 1);
  }
  if (
    response.statusCode !== 200 ||
    !/text\/html/i.test(response.headers["content-type"] || "")
  ) {
    response.destroy();
    throw Error("Page unavailable");
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response) {
    bytes += chunk.length;
    if (bytes > 2_000_000) {
      response.destroy();
      throw Error("Page too large");
    }
    chunks.push(chunk);
  }
  return { html: Buffer.concat(chunks).toString(), url: url.href };
}
export function extractProduct(html, url) {
  const $ = load(html),
    products = [];
  function visit(o) {
    if (Array.isArray(o)) {
      o.forEach(visit);
      return;
    }
    if (!o || typeof o !== "object") return;
    if ([o["@type"]].flat().includes("Product")) products.push(o);
    if (o["@graph"]) visit(o["@graph"]);
    if (o.mainEntity) visit(o.mainEntity);
    if (o.hasVariant) visit(o.hasVariant);
  }
  $('script[type="application/ld+json"]').each((_, s) => {
    try {
      visit(JSON.parse($(s).text()));
    } catch {
      /* Optional merchant metadata. */
    }
  });
  const matches = (link) => {
    try {
      return productUrl(new URL(link, url).href) === productUrl(url);
    } catch {
      return false;
    }
  };
  const matching = products.filter((p) => p.url && matches(p.url));
  const p =
    matching.length === 1
      ? matching[0]
      : products.length === 1
        ? products[0]
        : {};
  const offers = [p.offers || []]
    .flat()
    .filter((o) => o && o["@type"] === "Offer");
  const exact = offers.filter((o) => o.url && matches(o.url));
  const offer =
    exact.length === 1
      ? exact[0]
      : offers.length === 1 && (!offers[0].url || matches(offers[0].url))
        ? offers[0]
        : {};
  const image = [p.image || []].flat()[0],
    img = typeof image === "string" ? image : image?.url;
  const raw = String(offer.price ?? "");
  const variant = String(
    offer.sku || p.sku || p.gtin13 || p.productID || "",
  ).trim();
  // Query-selected variants require merchant confirmation of the selected offer.
  const variantSafe =
    !new URL(url).search ||
    !!(variant && (exact.length === 1 || matching.length === 1));
  const verified =
    variantSafe &&
    /(?:^|\/)InStock$/i.test(offer.availability || "") &&
    /^[A-Z]{3}$/.test(offer.priceCurrency || "") &&
    /^\d+(\.\d{1,4})?$/.test(raw) &&
    Number(raw) > 0;
  return {
    title: String(
      p.name ||
        $('meta[property="og:title"]').attr("content") ||
        $("title").text() ||
        "",
    )
      .trim()
      .slice(0, 240),
    image: typeof img === "string" && /^https:\/\//.test(img) ? img : "",
    retailer: new URL(url).hostname,
    variant,
    observation: verified
      ? {
          size: String(
            offer.itemOffered?.size?.name ??
              offer.itemOffered?.size ??
              p.size?.name ??
              p.size ??
              "",
          ),
          amount: Number(raw),
          currency: offer.priceCurrency,
          variant,
          identity: String(p["@id"] || p.url || p.name || url),
        }
      : null,
  };
}
export async function inspectProduct(url) {
  const page = await htmlAt(url);
  return extractProduct(page.html, page.url);
}
export function observe(list, item, product, time) {
  item.checkedAt = time;
  if (!product) {
    item.status = "Lookup unavailable";
    return;
  }
  if (!item.title) item.title = product.title;
  if (!item.image) item.image = product.image;
  if (!item.retailer) item.retailer = product.retailer;
  const price = product.observation;
  if (
    !price ||
    (item.variant && item.variant !== price.variant) ||
    (item.size &&
      item.size.trim().toLowerCase() !== price.size?.trim().toLowerCase())
  ) {
    item.status = "Price unverified";
    return;
  }
  const prev = item.history.at(-1);
  if (
    prev &&
    (prev.currency !== price.currency ||
      prev.variant !== price.variant ||
      prev.identity !== price.identity)
  ) {
    item.status = "Product details changed";
    return;
  }
  if (!item.variant) item.variant = price.variant;
  if (prev && prev.at >= time) return;
  item.history.push({ ...price, at: time });
  item.status = "Tracked";
  const baseline =
    prev || (item.baseline?.currency === price.currency ? item.baseline : null);
  if (baseline && price.amount < baseline.amount)
    list.alerts.unshift({
      id: randomUUID(),
      itemId: item.id,
      title: item.title || item.retailer,
      url: item.url,
      previous: baseline.amount,
      price: price.amount,
      currency: price.currency,
      at: time,
      emailTo: list.emailEnabled ? list.email : "",
      sent: false,
    });
}
