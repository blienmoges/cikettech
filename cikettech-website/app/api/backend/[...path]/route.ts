import { NextRequest } from "next/server";
import { getServerApiBase } from "../../../lib/api";

/**
 * Same-origin relay for the admin portal's browser requests.
 *
 * The browser calls /api/backend/api/admin/... on the portal's own origin and
 * this handler forwards the request to the backend server-side. Because the
 * browser never talks to the backend directly, CORS (ALLOWED_ORIGINS) and the
 * port the portal runs on no longer matter for admin actions.
 *
 * Only /api/admin/* is relayed, so this cannot be used as an open proxy.
 */
export const dynamic = "force-dynamic";

const FORWARDED_REQUEST_HEADERS = ["authorization", "content-type", "accept"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-disposition", "cache-control"];

async function relay(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const target = path.join("/");
  if (!target.startsWith("api/admin/") && target !== "api/admin") {
    return Response.json({ error: "Not found." }, { status: 404 });
  }

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = !["GET", "HEAD"].includes(request.method);

  let upstream: Response;
  try {
    upstream = await fetch(`${getServerApiBase()}/${target}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return Response.json(
      { error: "The CIKETTECH API is not reachable. Make sure the backend server is running." },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export const GET = relay;
export const POST = relay;
export const PUT = relay;
export const PATCH = relay;
export const DELETE = relay;
