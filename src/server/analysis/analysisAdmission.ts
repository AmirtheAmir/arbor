import { isIP } from "node:net";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 3;
const MAX_TRACKED_IPS = 10_000;
const MAX_CONCURRENT_ANALYSES = 2;

/** Trust forwarding headers only when Vercel is the ingress proxy. */
export function analysisClientIp(headers: Headers, onVercel = process.env.VERCEL === "1"): string | null {
  if (!onVercel) return "local";
  const ip = headers.get("x-forwarded-for")?.trim();
  if (!ip || !isIP(ip)) return null;
  if (isIP(ip) === 4) return ip;
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  // IPv4-mapped IPv6 and IPv4 must share the same quota.
  const mapped = /^::ffff:([\da-f]+):([\da-f]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const high = Number.parseInt(mapped[1], 16), low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

/** Per-instance admission control. Entries retain at most three timestamps. */
export function createAnalysisAdmission(now = Date.now) {
  const clients = new Map<string, { requests: number[]; active: boolean }>();
  let active = 0;
  let nextSweep = 0;
  return (ip: string): Response | (() => void) => {
    const time = now();
    if (time >= nextSweep) {
      for (const [key, client] of clients) {
        if (!client.active && client.requests.every((stamp) => stamp <= time - WINDOW_MS)) clients.delete(key);
      }
      nextSweep = time + WINDOW_MS;
    }
    let client = clients.get(ip);
    if (!client) {
      if (clients.size >= MAX_TRACKED_IPS) {
        return Response.json({ error: "Analysis admission capacity is full. Try again later." },
          { status: 503, headers: { "Retry-After": "60" } });
      }
      client = { requests: [], active: false };
      clients.set(ip, client);
    }
    client.requests = client.requests.filter((stamp) => stamp > time - WINDOW_MS);
    if (client.requests.length >= MAX_REQUESTS) {
      const retry = Math.max(1, Math.ceil((client.requests[0] + WINDOW_MS - time) / 1000));
      return Response.json({ error: "Maximum 3 analysis requests per minute per IP." },
        { status: 429, headers: { "Retry-After": String(retry) } });
    }
    // Count attempts too, so invalid bodies and overlapping requests consume quota.
    client.requests.push(time);
    if (client.active || active >= MAX_CONCURRENT_ANALYSES) {
      return Response.json({ error: client.active
        ? "Only one active analysis per IP is allowed."
        : "Too many archive analyses are running." },
      { status: 429, headers: { "Retry-After": "1" } });
    }
    client.active = true;
    active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      client.active = false;
      active -= 1;
    };
  };
}
