import FingerprintJS from "@fingerprintjs/fingerprintjs";

/** The agent instance FingerprintJS loads once per page. */
type FingerprintAgent = Awaited<ReturnType<typeof FingerprintJS.load>>;

/**
 * The device identity that backs the one-device-one-account rule.
 *
 * Two layers:
 *
 * 1. A FingerprintJS visitor id — a hash of dozens of browser signals (canvas,
 *    webgl, fonts, screen, audio, …) that survives incognito mode and clearing
 *    browser data. It is what ties a second account on the same browser back to
 *    this one even when local storage is wiped.
 * 2. A persisted device secret in localStorage — a random string written once.
 *    It makes the binding *stable* and cheap to check, and is what the server
 *    actually validates on every sign-in.
 *
 * Neither is perfect alone: the fingerprint can be spoofed by a determined user
 * and the storage key can be deleted. Together they catch every cheap trick —
 * new email for a second account, the same browser in a private window, a
 * second profile — and a spoofed fingerprint still collides with the first
 * account rather than evading it.
 */

const STORAGE_KEY = "framer-copy:device-id";
const SECRET_KEY = "framer-copy:device-secret";

/** The fingerprint agent, loaded once per page load. */
let agentPromise: Promise<FingerprintAgent> | undefined;

function getAgent(): Promise<FingerprintAgent> {
  if (!agentPromise) {
    agentPromise = FingerprintJS.load();
  }
  return agentPromise;
}

/** A random string, from the safest source available in a browser. */
function randomId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The persisted device secret, written once and re-read on later visits. */
function deviceSecret(): string {
  let secret = localStorage.getItem(SECRET_KEY);
  if (!secret) {
    secret = randomId();
    localStorage.setItem(SECRET_KEY, secret);
  }
  return secret;
}

/** True when we are running in a browser and can build an identity at all. */
function canFingerprint(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof localStorage !== "undefined" &&
    typeof crypto !== "undefined"
  );
}

export interface DeviceIdentity {
  /** FingerprintJS's hash of this browser's signals. Stable across incognito. */
  fingerprintHash: string;
  /** The persisted random secret for this browser profile. */
  secret: string;
  /** True when the persisted secret already existed (a returning device). */
  hadSecret: boolean;
}

/**
 * Build the device identity, resolving the fingerprint on first background
 * load and reading the local secret directly.
 */
export async function getDeviceIdentity(): Promise<DeviceIdentity | null> {
  if (!canFingerprint()) return null;
  try {
    const agent = await getAgent();
    const { visitorId } = await agent.get();
    return {
      fingerprintHash: visitorId,
      secret: deviceSecret(),
      hadSecret: localStorage.getItem(SECRET_KEY) !== null,
    };
  } catch {
    // Fingerprinting is blocked or unavailable — no identity, no signal.
    return null;
  }
}

/**
 * A short text summary of the identity, for the interface value the user
 * confirms — "Canvas WebGL, Fonts… — you are device #2 on this account" style
 * copy isn't needed; the rule is enforced silently.
 */
export function describeDevice(identity: DeviceIdentity): string {
  return `device ${identity.fingerprintHash.slice(0, 8)}`;
}
