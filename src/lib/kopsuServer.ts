import { KOPSU_BASE_URL, getKopsuErrorMessage } from "@/lib/kopsu";

interface CacheEntry {
  data: unknown;
  until: number;
}

const menuCache = new Map<string, CacheEntry>();
const pendingRequests = new Map<string, Promise<ProxyResult>>();

export interface ProxyResult {
  data: unknown;
  status: number;
  retryAfter?: string | null;
}

export function getKopsuApiKey(): string | null {
  const key = process.env.MENU_API_KEY?.trim();
  return key ? key : null;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    ""
  );
}

export function missingKeyResponse(): Response {
  return Response.json(
    {
      error: {
        code: "missing_key",
        message: getKopsuErrorMessage("missing_key"),
      },
    },
    { status: 503 }
  );
}

function getMenuTtlSeconds(path: string): number {
  if (path === "/menu") return 3600;
  if (path.includes("/products/")) return 120;
  if (path.split("?")[0].endsWith("/outlets")) return 60;
  return 300;
}

export async function fetchKopsuMenuCached(path: string, visitorIp: string): Promise<ProxyResult> {
  const apiKey = getKopsuApiKey();
  if (!apiKey) {
    return {
      data: {
        error: {
          code: "missing_key",
          message: getKopsuErrorMessage("missing_key"),
        },
      },
      status: 503,
    };
  }

  const hit = menuCache.get(path);
  if (hit && hit.until > Date.now()) {
    return { data: hit.data, status: 200 };
  }
  menuCache.delete(path);

  const existing = pendingRequests.get(path);
  if (existing) return existing;

  const task = (async (): Promise<ProxyResult> => {
    try {
      const headers: Record<string, string> = {
        "X-API-Key": apiKey,
      };
      if (visitorIp) headers["X-Visitor"] = visitorIp;

      const res = await fetch(KOPSU_BASE_URL + path, {
        method: "GET",
        headers,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });

      const data = await res.json().catch(() => ({
        error: { code: "internal_error", message: "Respons server tidak valid." },
      }));

      if (res.ok) {
        if (menuCache.size >= 200) {
          const firstKey = menuCache.keys().next().value;
          if (firstKey) menuCache.delete(firstKey);
        }
        menuCache.set(path, {
          data,
          until: Date.now() + getMenuTtlSeconds(path) * 1000,
        });
      }

      return {
        data,
        status: res.status,
        retryAfter: res.headers.get("retry-after"),
      };
    } catch {
      return {
        data: {
          error: {
            code: "temporarily_unavailable",
            message: getKopsuErrorMessage("temporarily_unavailable"),
          },
        },
        status: 503,
      };
    } finally {
      pendingRequests.delete(path);
    }
  })();

  pendingRequests.set(path, task);
  return task;
}

export async function fetchKopsuShop(
  method: "GET" | "POST",
  path: string,
  options?: {
    body?: unknown;
    idempotencyKey?: string | null;
    visitorIp?: string;
    timeoutMs?: number;
  }
): Promise<ProxyResult> {
  const apiKey = getKopsuApiKey();
  if (!apiKey) {
    return {
      data: {
        error: {
          code: "missing_key",
          message: getKopsuErrorMessage("missing_key"),
        },
      },
      status: 503,
    };
  }

  const headers: Record<string, string> = {
    "X-API-Key": apiKey,
    "Content-Type": "application/json",
  };
  if (options?.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }
  if (options?.visitorIp) {
    headers["X-Visitor"] = options.visitorIp;
  }

  try {
    const res = await fetch(KOPSU_BASE_URL + path, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(options?.timeoutMs ?? 60000),
    });

    const data = await res.json().catch(() => ({
      error: { code: "internal_error", message: "Respons server tidak valid." },
    }));

    return {
      data,
      status: res.status,
      retryAfter: res.headers.get("retry-after"),
    };
  } catch {
    return {
      data: {
        error: {
          code: "temporarily_unavailable",
          message: getKopsuErrorMessage("temporarily_unavailable"),
        },
      },
      status: 503,
    };
  }
}
