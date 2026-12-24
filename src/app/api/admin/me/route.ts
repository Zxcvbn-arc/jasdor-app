import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }

  return Response.json({
    admin: {
      id: String(session.adminId),
      email: session.email,
      name: session.name,
    },
    csrfToken: session.csrfSecret,
  });
}
