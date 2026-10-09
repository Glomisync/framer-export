/**
 * Which addresses this app is allowed to fetch.
 *
 * The site checks and the export build fetch addresses that came from a user,
 * on the server, with the deployment's own network access. Without a rule for
 * where those addresses may point, anyone with an account could ask the server
 * to load something only it can reach — loopback, a private range, a cloud
 * metadata endpoint — and read back what came out of it (a page title, or
 * whether an export succeeded).
 *
 * This module is deliberately pure and free of Node or Convex imports, so the
 * rules can be tested directly. Looking a hostname up needs the network and
 * lives in `safeFetch.ts`; everything here works on the text of a URL, which is
 * enough because the URL parser has already canonicalised the address by the
 * time these run.
 */

/** The only ports a published site is fetched from. */
const ALLOWED_PORTS = new Set(["", "80", "443"]);

/** Hostnames that can only ever name something on this machine or network. */
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
]);

/** Suffixes that only ever belong to a local network or a resolver's own data. */
const BLOCKED_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".home.arpa",
  ".in-addr.arpa",
  ".ip6.arpa",
];

/** Strip the brackets the URL parser puts around an IPv6 literal. */
function bare(address: string): string {
  return address.replace(/^\[/, "").replace(/\]$/, "");
}

/**
 * Read a dotted quad, or null when this is not one.
 *
 * The URL parser has already canonicalised the alternative ways of writing an
 * address by the time anything here sees it: decimal (`http://2130706433/`),
 * hex (`0x7f.1`) and octal (`0177.0.0.1`) all arrive as `127.0.0.1`. This only
 * has to read a plain dotted quad.
 */
export function ipv4Parts(address: string): number[] | null {
  const text = bare(address);
  if (text.includes(":")) return null;
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  const numbers = parts.map((part) =>
    /^\d{1,3}$/.test(part) ? Number(part) : Number.NaN,
  );
  if (numbers.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return numbers;
}

/**
 * True for an IPv4 address that is not a public one.
 *
 * The list is the one every SSRF write-up ends up with: this-network, private,
 * loopback, link-local (which is where the cloud metadata services live),
 * carrier-grade NAT, the benchmarking and documentation ranges, and everything
 * from multicast upward.
 */
export function isPrivateIpv4(parts: number[]): boolean {
  const [a, b] = parts;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51) return true;
  if (a === 203 && b === 0) return true;
  if (a >= 224) return true;
  return false;
}

/** The four bytes an IPv4-mapped IPv6 address carries, or null. */
function mappedIpv4(value: string): number[] | null {
  // Dotted form: ::ffff:127.0.0.1
  const dotted = /(?:^|:)((?:\d{1,3}\.){3}\d{1,3})$/.exec(value);
  if (dotted) return ipv4Parts(dotted[1]);

  // Hex form, which is what the URL parser produces from the dotted one:
  // ::ffff:7f00:1
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(value);
  if (!hex) return null;
  const high = Number.parseInt(hex[1], 16);
  const low = Number.parseInt(hex[2], 16);
  return [high >> 8, high & 0xff, low >> 8, low & 0xff];
}

/**
 * True for an IPv6 address that is not a public one.
 *
 * The first hextet is enough for the ranges that matter, once the addresses
 * that carry an embedded IPv4 have been unpacked: a request to
 * `[::ffff:127.0.0.1]` is a request to loopback, and `64:ff9b::/96` and
 * `2002::/16` embed an IPv4 address that decides where it actually goes.
 */
export function isPrivateIpv6(address: string): boolean {
  const value = bare(address).toLowerCase();

  if (value === "::" || value === "::1") return true;

  const mapped = mappedIpv4(value);
  if (mapped) return isPrivateIpv4(mapped);

  // NAT64 and 6to4, which both reach an IPv4 address chosen by the sender.
  if (value.startsWith("64:ff9b:") || value.startsWith("2002:")) return true;

  const head = value.split(":")[0] ?? "";
  if (/^f[cd]/.test(head)) return true; // fc00::/7 unique local
  if (/^fe[89ab]/.test(head)) return true; // fe80::/10 link local
  if (/^ff/.test(head)) return true; // ff00::/8 multicast
  if (/^2001:0?db8/.test(value)) return true; // documentation
  return false;
}

/** True for any address — literal, resolved or mapped — that is not public. */
export function isPrivateAddress(address: string): boolean {
  const text = bare(address);
  if (text.includes(":")) return isPrivateIpv6(text);
  const parts = ipv4Parts(text);
  return parts === null ? false : isPrivateIpv4(parts);
}

/**
 * Why this URL cannot be fetched, or null when it may be.
 *
 * Returned as a sentence rather than a boolean so the reason can be shown to
 * whoever typed the address — "that address is not a public one" tells them
 * what to fix, where a silent failure would just look broken.
 */
export function unfetchableReason(parsed: URL): string | null {
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return `Only http and https addresses can be fetched — “${parsed.protocol}” is not one of them.`;
  }
  if (!ALLOWED_PORTS.has(parsed.port)) {
    return `Nothing is fetched from port ${parsed.port}. Use a normal web address.`;
  }

  const host = bare(parsed.hostname.toLowerCase());
  if (BLOCKED_HOSTNAMES.has(host)) return `${host} is a local address.`;
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return `${host} is a local address.`;
  }

  if (host.includes(":")) {
    return isPrivateIpv6(host) ? `${host} is not a public address.` : null;
  }

  const parts = ipv4Parts(host);
  if (parts) {
    return isPrivateIpv4(parts) ? `${host} is not a public address.` : null;
  }

  // A public site is named with a dotted host; a bare name is something on an
  // internal network, such as a service the deployment can reach by name.
  if (!host.includes(".")) return `${host} is not a public address.`;
  return null;
}
