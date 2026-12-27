import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

const JOB_ID_PATTERN = /^job_[a-zA-Z0-9_-]{1,60}$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }

  const { jobId } = await context.params;
  if (!JOB_ID_PATTERN.test(jobId)) {
    return Response.json(
      { error: { code: "job_not_found", message: "Format ID job akun tidak valid." } },
      { status: 400 }
    );
  }

  const result = await fetchKopsuShop(
    "GET",
    `/shop/account-jobs/${encodeURIComponent(jobId)}`,
    {
      visitorIp: getClientIp(request),
      timeoutMs: 15000,
    }
  );

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
