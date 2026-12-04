import { NextResponse } from "next/server";

const FALLBACK_STUN: RTCIceServer[] = [
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.nextcloud.com:443" },
];

type TurnCache = {
  iceServers: RTCIceServer[];
  hasTurn: boolean;
  expiresAt: number;
};

let cache: TurnCache | null = null;

export async function GET() {
  const now = Date.now();
  if (cache && now < cache.expiresAt) {
    return NextResponse.json(
      { iceServers: cache.iceServers, hasTurn: cache.hasTurn },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const cfTokenId = process.env.CF_TURN_TOKEN_ID?.trim();
  const cfApiToken = process.env.CF_TURN_API_TOKEN?.trim();
  if (cfTokenId && cfApiToken) {
    try {
      const res = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTokenId)}/credentials/generate-ice-servers`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfApiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ttl: 86400 }),
          signal: AbortSignal.timeout(4000),
        },
      );
      if (res.ok) {
        const data = (await res.json()) as { iceServers?: RTCIceServer | RTCIceServer[] };
        const turnList = Array.isArray(data.iceServers)
          ? data.iceServers
          : data.iceServers
            ? [data.iceServers]
            : [];
        if (turnList.length > 0) {
          const iceServers = [...FALLBACK_STUN, ...turnList];
          cache = { iceServers, hasTurn: true, expiresAt: now + 3600_000 };
          return NextResponse.json(
            { iceServers, hasTurn: true },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
      }
    } catch {
      // Fallback to STUN below
    }
  }

  const meteredDomain = process.env.METERED_DOMAIN?.trim();
  const meteredKey = process.env.METERED_API_KEY?.trim();
  if (meteredDomain && meteredKey) {
    try {
      const res = await fetch(
        `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (res.ok) {
        const turnList = (await res.json()) as RTCIceServer[];
        if (Array.isArray(turnList) && turnList.length > 0) {
          const iceServers = [...FALLBACK_STUN, ...turnList];
          cache = { iceServers, hasTurn: true, expiresAt: now + 3600_000 };
          return NextResponse.json(
            { iceServers, hasTurn: true },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
      }
    } catch {
      // Fallback to STUN below
    }
  }

  return NextResponse.json(
    { iceServers: FALLBACK_STUN, hasTurn: false },
    { headers: { "Cache-Control": "no-store" } },
  );
}
