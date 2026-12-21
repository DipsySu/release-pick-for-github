const SHA256_RE = /^(?:sha256:)?([a-f0-9]{64})$/i;
// Block ASCII C0/DEL, C1 controls and Unicode bidirectional overrides that can spoof terminal previews.
const UNSAFE_CHARS_RE = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

export function hasUnsafeControlCharacter(value: string): boolean {
  return UNSAFE_CHARS_RE.test(value);
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\"'\"'")}'`;
}

/** Returns a bare SHA-256 hex digest when GitHub supplied one. */
export function sha256Hex(digest?: string): string | null {
  const match = digest?.match(SHA256_RE);
  return match ? match[1].toLowerCase() : null;
}

function isGitHubReleaseDownload(url: string): boolean {
  if (hasUnsafeControlCharacter(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:'
      && parsed.host === 'github.com'
      && !parsed.username
      && !parsed.password
      && /^\/[^/]+\/[^/]+\/releases\/download\/.+/.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function isSafeFilename(name: string): boolean {
  return name !== ''
    && name !== '-'
    && name !== '.'
    && name !== '..'
    && !hasUnsafeControlCharacter(name)
    && !/[\\/]/.test(name);
}

/**
 * Creates a GNU/Linux or WSL command that downloads one GitHub Release asset.
 * The caller decides which asset to expose. Invalid input deliberately returns
 * null so a filename or URL can never become shell syntax.
 */
export function createDownloadCommand(url: string, name: string, digest?: string): string | null {
  if (!isGitHubReleaseDownload(url) || !isSafeFilename(name)) return null;

  const download = `curl --fail --location --globoff --output ${shellQuote(name)} -- ${shellQuote(url)}`;
  const hash = sha256Hex(digest);
  if (!hash) return download;

  return `${download} && printf '%s  %s\\n' ${shellQuote(hash)} ${shellQuote(name)} | sha256sum -c -`;
}
