import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { ValidationError } from "@/lib/services/classification";

/**
 * Reads one public web page for the inventory pre-fill (feedback 2.10).
 *
 * The URL comes from a user, so the request must not reach anything inside
 * our hosting network (SSRF): only http(s) on the standard ports, no
 * credentials in the URL, and every address the host name resolves to must be
 * public. The check runs in the socket's own DNS lookup, so the address that
 * is checked is the address that is connected to (no DNS-rebinding gap), and
 * again for every redirect.
 */

const MAX_BYTES = 1_500_000;
const MAX_TEXT = 60_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;

export type FetchedPage = { url: string; title: string | null; text: string };

export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ValidationError("Enter a full web address, starting with https://");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ValidationError("Only http and https addresses can be read.");
  if (url.username || url.password) throw new ValidationError("Leave the user name and password out of the address.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new ValidationError("Only addresses on the standard web ports can be read.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) ? !isPublicAddress(host) : !host.includes(".") || /\.(local|internal|localhost|home|lan|corp)$/i.test(host)) {
    throw new ValidationError("This address is not a public website.");
  }
  return url;
}

/** True for addresses on the public internet; false for loopback, private, link-local, CGNAT, multicast and reserved ranges. */
export function isPublicAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 4) {
    const [a, b] = address.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 169 && b === 254) return false; // link-local, cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || (b === 0 && [0, 2].includes(Number(address.split(".")[2]))))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && Number(address.split(".")[2]) === 100))) return false;
    if (a === 203 && b === 0 && Number(address.split(".")[2]) === 113) return false;
    return true;
  }
  if (v === 6) {
    const s = address.toLowerCase();
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicAddress(mapped[1]);
    if (s === "::" || s === "::1") return false;
    // Only global unicast (2000::/3) is public; excludes ULA fc00::/7, link-local fe80::/10, multicast ff00::/8.
    if (!/^[23]/.test(s)) return false;
    if (s.startsWith("2001:db8") || s.startsWith("2001:0db8")) return false; // documentation
    return true;
  }
  return false;
}

/** DNS lookup that refuses non-public answers; used by the socket itself. */
function guardedLookup(
  hostname: string,
  options: { all?: boolean; family?: number | string },
  callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
) {
  dnsLookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, []);
    const list = addresses as LookupAddress[];
    if (!list.length || list.some((a) => !isPublicAddress(a.address))) {
      const e: NodeJS.ErrnoException = new Error("blocked address");
      e.code = "EBLOCKED";
      return callback(e, []);
    }
    if (options.all) callback(null, list);
    else callback(null, list[0].address, list[0].family);
  });
}

function requestOnce(url: URL): Promise<{ status: number; location?: string; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: guardedLookup as never,
        headers: { "user-agent": "ActumInventoryPrefill/1.0", accept: "text/html,text/plain;q=0.9" },
        timeout: TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, type: "", body: Buffer.alloc(0) });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            res.destroy();
            resolve({ status, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks) });
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

export async function fetchPublicPage(raw: string): Promise<FetchedPage> {
  let url = assertPublicUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res;
    try {
      res = await requestOnce(url);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      throw new ValidationError(
        code === "EBLOCKED" ? "This address is not a public website." : "The page could not be read. Check the address, or paste the text instead.",
      );
    }
    if (res.location) {
      url = assertPublicUrl(new URL(res.location, url).toString());
      continue;
    }
    if (res.status >= 400) throw new ValidationError(`The page answered with an error (${res.status}). Check the address, or paste the text instead.`);
    if (!/text\/html|text\/plain|application\/xhtml/i.test(res.type)) {
      throw new ValidationError("This address is not a web page. Upload a PDF in the materials box instead.");
    }
    const body = res.body.toString("utf8");
    const page = /html/i.test(res.type) ? htmlToText(body) : { title: null, text: body };
    const text = page.text.slice(0, MAX_TEXT).trim();
    if (text.length < 40) throw new ValidationError("The page has almost no text we can read (it may need JavaScript). Paste the text instead.");
    return { url: url.toString(), title: page.title, text };
  }
  throw new ValidationError("The address redirects too many times.");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " ";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Visible text of an HTML page, with the meta description, keeping paragraph breaks. */
export function htmlToText(html: string): { title: string | null; text: string } {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const description = html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1];
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article|\/header|\/footer)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decode(body)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  return {
    title: title ? decode(title).replace(/\s+/g, " ").trim() || null : null,
    text: description ? `${decode(description).trim()}\n\n${text}` : text,
  };
}
