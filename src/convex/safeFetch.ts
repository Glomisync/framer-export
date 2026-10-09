"use node";

import { lookup } from "node:dns/promises";
import { isPrivateAddress, ipv4Parts, unfetchableReason } from "./networkRules";

/**
 * The one way this app fetches an address that came from a user.
 *
 * Every check the site verifier and the export build need is here, in one
 * place, because a fetch that skips a step is a fetch that skips it everywhere:
 *
 *   - the URL's own address is checked before the request (see
 *     `networkRules.ts` for what counts as private);
 *   - the hostname is resolved and every address it answers with is checked,
 *     so a public-looking name that points at 10.x is refused;
 *   - redirects are followed by hand, because `redirect: "follow"` would take
 *     the second request somewhere the first check never saw;
 *   - each request is bounded by a timeout so one slow host cannot stall a
 *     build.
 *
 * What this does not close: the name is resolved once and then connected to by
 * `fetch`, so an attacker who controls DNS for the name and answers differently
 * on the second lookup (a rebinding attack) is not caught. Closing that
 * properly needs connecting to the resolved address directly, which would mean
 * handling TLS certificates by hand. It is written down here rather than
 * quietly assumed away.
 */

/** How many redirects we follow before giving up on an address. */
const MAX_REDIRECTS = 5;

export type SafeFetchOutcome =
  | { ok: true; response: Response; url: URL }
  | { ok: false; reason: string };

/**
 * Check a hostname by asking the resolver, so a public name pointing at a
 * private address is caught before the connection is made.
 */
async function resolveRefusal(hostname: string): Promise<string | null> {
  // A literal address needs no lookup; the URL checks already judged it.
  if (ipv4Parts(hostname) || hostname.includes(":")) return null;

  let addresses: { address: string }[];
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    return `We could not look up ${hostname}.`;
  }

  for (const { address } of addresses) {
    if (isPrivateAddress(address)) {
      return `${hostname} resolves to ${address}, which is not a public address.`;
    }
  }
  return null;
}

/** Fetch a user-supplied address, refusing anything that is not public. */
export async function safeFetch(
  rawUrl: string,
  timeoutMs: number,
  userAgent: string,
): Promise<SafeFetchOutcome> {
  let current = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return { ok: false, reason: "That is not a valid web address." };
    }

    // Checked again on every hop: a redirect is a second request, and the whole
    // point of this function is that the second request is checked too.
    const refusal = unfetchableReason(parsed);
    if (refusal) return { ok: false, reason: refusal };

    const resolved = await resolveRefusal(parsed.hostname);
    if (resolved) return { ok: false, reason: resolved };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(parsed, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": userAgent },
      });
    } catch {
      // Timeouts, DNS failures and refused connections read the same way.
      return { ok: false, reason: "The address did not respond." };
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { ok: true, response, url: parsed };
      if (hop === MAX_REDIRECTS) {
        return { ok: false, reason: "That address redirects too many times." };
      }
      try {
        current = new URL(location, parsed).toString();
      } catch {
        return { ok: false, reason: "That address redirects somewhere invalid." };
      }
      continue;
    }

    return { ok: true, response, url: parsed };
  }

  return { ok: false, reason: "That address redirects too many times." };
}
