/** Server-side calls to the database API over the server's private network.
 *
 *  The database API runs on the same server as this site.  Without this, a
 *  server-side call still goes out to the public https address and comes back
 *  in: a TLS handshake, compression and a proxy hop for every wave of reads.
 *  Measured on 2026-12-31: five big reads together took 250 ms that way and
 *  63 ms over the private network.
 *
 *  SUPABASE_INTERNAL_URL (for example http://supabase-envoy-...:8000) switches
 *  it on.  The Supabase clients keep the PUBLIC address: the sign-in cookie,
 *  storage links and the browser all depend on it.  Only the transport of a
 *  server-side call is swapped here.
 *
 *  Safety:
 *   - the private route is used only after a health probe on it has answered;
 *   - a call that fails on it is sent again over the public address when a
 *     repeat cannot write twice (a read, or a connection that never opened),
 *     and the private route is left alone until a later probe answers;
 *   - with the variable unset this is plain fetch, exactly as before. */

const PROBE_EVERY_MS = 60_000;
const PROBE_TIMEOUT_MS = 1_500;

/** Errors raised before any byte of the request left: repeating is safe. */
const NEVER_SENT = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
]);

const state = { up: false, probing: false, nextProbe: 0 };

const trim = (v: string | undefined) => (v ?? "").replace(/\/+$/, "");

function probe(base: string): void {
  if (state.probing || Date.now() < state.nextProbe) return;
  state.probing = true;
  state.nextProbe = Date.now() + PROBE_EVERY_MS;
  // A different address every time, so no cache can answer for the server.
  fetch(`${base}/auth/v1/health?probe=${Date.now()}`, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
    .then((r) => {
      state.up = r.status < 500;
    })
    .catch(() => {
      state.up = false;
    })
    .finally(() => {
      state.probing = false;
    });
}

export const serverFetch: typeof fetch = async (input, init) => {
  const priv = trim(process.env.SUPABASE_INTERNAL_URL);
  const pub = trim(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!priv || !pub || !(typeof input === "string" || input instanceof URL)) return fetch(input, init);

  const url = String(input);
  if (!url.startsWith(pub + "/")) return fetch(input, init);

  if (!state.up) {
    probe(priv);
    return fetch(input, init);
  }

  try {
    return await fetch(priv + url.slice(pub.length), init);
  } catch (err) {
    // The caller gave up on the request: nothing is wrong with the route.
    if (init?.signal?.aborted) throw err;

    state.up = false;
    state.nextProbe = Date.now() + PROBE_EVERY_MS;

    const method = (init?.method ?? "GET").toUpperCase();
    const code = (err as { cause?: { code?: string } } | null)?.cause?.code ?? "";
    const isRead = method === "GET" || method === "HEAD";
    const bodyCanBeResent = !(typeof ReadableStream !== "undefined" && init?.body instanceof ReadableStream);
    if ((isRead || NEVER_SENT.has(code)) && bodyCanBeResent) return fetch(input, init);
    throw err;
  }
};
