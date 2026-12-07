/**
 * Edge- & Node-compatible authentication utilities for RogueGPT 2.0 Web Studio.
 * Uses only the Web Crypto API (`crypto.subtle` / `crypto.getRandomValues`) so the
 * exact same verification logic runs in Next.js Edge middleware and Node API routes.
 */

export const SESSION_COOKIE_NAME = "roguegpt_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

const encoder = new TextEncoder();

export interface AuthConfigState {
  authDisabled: boolean;
  authConfigured: boolean;
}

export function isAuthDisabled(): boolean {
  const hasPassword = Boolean(
    process.env.ROGUEGPT_ADMIN_PASSWORD?.trim() ||
      process.env.ROGUEGPT_ADMIN_PASSWORD_HASH?.trim()
  );
  if (hasPassword) return false;
  return process.env.ROGUEGPT_AUTH_DISABLED?.trim().toLowerCase() === "true";
}

export function isAuthConfigured(): boolean {
  return Boolean(
    process.env.ROGUEGPT_ADMIN_PASSWORD?.trim() ||
      process.env.ROGUEGPT_ADMIN_PASSWORD_HASH?.trim()
  );
}

export function getAuthConfigState(): AuthConfigState {
  return {
    authDisabled: isAuthDisabled(),
    authConfigured: isAuthConfigured(),
  };
}

export function shouldUseSecureCookie(): boolean {
  const override = process.env.ROGUEGPT_COOKIE_SECURE?.trim().toLowerCase();
  if (override === "false" || override === "0") return false;
  if (override === "true" || override === "1") return true;
  return process.env.NODE_ENV === "production";
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array | null {
  const normalized = hex.trim().toLowerCase();
  if (normalized.length === 0 || normalized.length % 2 !== 0) return null;
  if (!/^[0-9a-f]+$/.test(normalized)) return null;
  const bytes = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const av = i < a.length ? a[i] : 0;
    const bv = i < b.length ? b[i] : 0;
    diff |= av ^ bv;
  }
  return diff === 0;
}

export async function sha256Bytes(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return new Uint8Array(digest);
}

export async function sha256Hex(input: string): Promise<string> {
  return bytesToHex(await sha256Bytes(input));
}

function getPasswordSecretMaterial(): string | null {
  const plain = process.env.ROGUEGPT_ADMIN_PASSWORD?.trim();
  if (plain) return plain;
  const hash = process.env.ROGUEGPT_ADMIN_PASSWORD_HASH?.trim();
  if (hash) return hash;
  return null;
}

async function getSessionSigningKey(): Promise<CryptoKey | null> {
  const explicitSecret = process.env.ROGUEGPT_SESSION_SECRET?.trim();
  let keyMaterial: Uint8Array;

  if (explicitSecret) {
    keyMaterial = await sha256Bytes(explicitSecret);
  } else {
    const passwordMaterial = getPasswordSecretMaterial();
    if (!passwordMaterial) return null;
    keyMaterial = await sha256Bytes(`roguegpt-session:${passwordMaterial}`);
  }

  return crypto.subtle.importKey(
    "raw",
    keyMaterial.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

async function hmacHex(key: CryptoKey, message: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

/**
 * Verifies a user-supplied password against ROGUEGPT_ADMIN_PASSWORD (plaintext)
 * or ROGUEGPT_ADMIN_PASSWORD_HASH (`sha256:<hex>`). Compares SHA-256 digests
 * in constant time so password length or prefix never leaks.
 */
export async function verifyAdminPassword(candidate: string): Promise<boolean> {
  if (typeof candidate !== "string" || candidate.length === 0) return false;

  const configuredHash = process.env.ROGUEGPT_ADMIN_PASSWORD_HASH?.trim();
  if (configuredHash) {
    const rawHex = configuredHash.toLowerCase().startsWith("sha256:")
      ? configuredHash.slice("sha256:".length)
      : configuredHash;
    const expectedBytes = hexToBytes(rawHex);
    if (!expectedBytes || expectedBytes.length !== 32) return false;
    const candidateBytes = await sha256Bytes(candidate);
    return constantTimeEqualBytes(candidateBytes, expectedBytes);
  }

  const configuredPlain = process.env.ROGUEGPT_ADMIN_PASSWORD?.trim();
  if (!configuredPlain) return false;

  const [candidateDigest, expectedDigest] = await Promise.all([
    sha256Bytes(candidate),
    sha256Bytes(configuredPlain),
  ]);
  return constantTimeEqualBytes(candidateDigest, expectedDigest);
}

/**
 * Verifies an optional `Authorization: Bearer <token>` against `ROGUEGPT_API_TOKEN`
 * using constant-time digest comparison.
 */
export async function verifyBearerToken(
  authorizationHeader: string | null | undefined
): Promise<boolean> {
  const configuredToken = process.env.ROGUEGPT_API_TOKEN?.trim();
  if (!configuredToken || !authorizationHeader) return false;

  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
  if (!match) return false;

  const suppliedToken = match[1].trim();
  if (!suppliedToken) return false;

  const [suppliedDigest, expectedDigest] = await Promise.all([
    sha256Bytes(suppliedToken),
    sha256Bytes(configuredToken),
  ]);
  return constantTimeEqualBytes(suppliedDigest, expectedDigest);
}

/**
 * Creates a signed session token: `<expUnixSeconds>.<nonceHex>.<hmacSha256Hex>`.
 */
export async function createSessionToken(
  maxAgeSeconds: number = SESSION_MAX_AGE_SECONDS
): Promise<string> {
  const key = await getSessionSigningKey();
  if (!key) {
    throw new Error("RogueGPT authentication is not configured.");
  }

  const exp = Math.floor(Date.now() / 1000) + maxAgeSeconds;
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = bytesToHex(nonceBytes);
  const payload = `${exp}.${nonce}`;
  const sig = await hmacHex(key, payload);
  return `${payload}.${sig}`;
}

/**
 * Verifies a signed session token's format, expiration, and HMAC-SHA256 signature.
 */
export async function verifySessionToken(
  token: string | null | undefined
): Promise<boolean> {
  if (!token || typeof token !== "string") return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [expStr, nonce, sigHex] = parts;
  if (!/^\d+$/.test(expStr)) return false;
  if (!/^[0-9a-f]{16,64}$/i.test(nonce)) return false;

  const sigBytes = hexToBytes(sigHex);
  if (!sigBytes || sigBytes.length !== 32) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const key = await getSessionSigningKey();
  if (!key) return false;

  const expectedHex = await hmacHex(key, `${expStr}.${nonce}`);
  const expectedBytes = hexToBytes(expectedHex);
  if (!expectedBytes) return false;

  return constantTimeEqualBytes(sigBytes, expectedBytes);
}

/**
 * Sanitizes a post-login redirect target to prevent open redirects.
 */
export function sanitizeNextPath(nextParam: string | null | undefined): string {
  if (!nextParam || typeof nextParam !== "string") return "/";
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  if (trimmed === "/login" || trimmed.startsWith("/login?")) return "/";
  return trimmed;
}

export function buildSessionCookieOptions(maxAgeSeconds: number = SESSION_MAX_AGE_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
