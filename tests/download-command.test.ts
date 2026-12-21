import { describe, expect, it } from 'vitest';
import { createDownloadCommand, sha256Hex } from '../src/core/download-command';

const URL = 'https://github.com/fatedier/frp/releases/download/v0.72.1/frp_0.72.1_linux_amd64.tar.gz';
const HASH = 'c250523f290c13a5d6b755cde49c405cd99f016209aa009c27eaf706a845612a';

describe('sha256Hex', () => {
  it('accepts only a full SHA-256 digest, with or without GitHub’s prefix', () => {
    expect(sha256Hex(HASH.toUpperCase())).toBe(HASH);
    expect(sha256Hex(`sha256:${HASH}`)).toBe(HASH);
    expect(sha256Hex('sha512:' + HASH)).toBeNull();
    expect(sha256Hex(HASH.slice(0, -1))).toBeNull();
    expect(sha256Hex()).toBeNull();
  });
});

describe('createDownloadCommand', () => {
  it('downloads and checks a GitHub asset with an inline SHA-256', () => {
    expect(createDownloadCommand(URL, 'frp_0.72.1_linux_amd64.tar.gz', `sha256:${HASH}`)).toBe(
      "curl --fail --location --globoff --output 'frp_0.72.1_linux_amd64.tar.gz' -- 'https://github.com/fatedier/frp/releases/download/v0.72.1/frp_0.72.1_linux_amd64.tar.gz' && printf '%s  %s\\n' 'c250523f290c13a5d6b755cde49c405cd99f016209aa009c27eaf706a845612a' 'frp_0.72.1_linux_amd64.tar.gz' | sha256sum -c -"
    );
  });

  it('uses a download-only command when no valid SHA-256 exists', () => {
    expect(createDownloadCommand(URL, 'frp.tar.gz', 'sha512:abc')).toBe(
      "curl --fail --location --globoff --output 'frp.tar.gz' -- 'https://github.com/fatedier/frp/releases/download/v0.72.1/frp_0.72.1_linux_amd64.tar.gz'"
    );
  });

  it('quotes shell metacharacters and disables curl URL globbing', () => {
    const name = "release; touch pwned ' [x].tar.gz";
    const command = createDownloadCommand(URL + '?name=[x]', name, HASH);
    expect(command).toContain("--globoff --output 'release; touch pwned '\"'\"' [x].tar.gz'");
    expect(command).toContain("-- 'https://github.com/fatedier/frp/releases/download/v0.72.1/frp_0.72.1_linux_amd64.tar.gz?name=[x]'");
    expect(command).toContain("'release; touch pwned '\"'\"' [x].tar.gz' | sha256sum -c -");
  });

  it('rejects non-GitHub downloads and filenames that can alter paths or checksum input', () => {
    expect(createDownloadCommand('https://example.com/app.tar.gz', 'app.tar.gz')).toBeNull();
    expect(createDownloadCommand(URL, '-')).toBeNull();
    expect(createDownloadCommand(URL, '../app.tar.gz')).toBeNull();
    expect(createDownloadCommand(URL, 'folder/app.tar.gz')).toBeNull();
    expect(createDownloadCommand(URL, 'app\\name.tar.gz')).toBeNull();
    expect(createDownloadCommand(URL, 'app\nname.tar.gz')).toBeNull();
    expect(createDownloadCommand(URL, 'app-\u202egz.rat.sh')).toBeNull();
    expect(createDownloadCommand(URL, 'app-\u009b31m.tar.gz')).toBeNull();
    expect(createDownloadCommand(URL + '\n&& whoami', 'app.tar.gz')).toBeNull();
    expect(createDownloadCommand(URL + '\u2066', 'app.tar.gz')).toBeNull();
  });
});
