import { describe, expect, it, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { Role } from "@/lib/constants/enums";
import { validateSession } from "@/lib/auth/session";

vi.mock("@/lib/auth/session", () => ({
  validateSession: vi.fn(),
}));

describe("Next.js Middleware Proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes through public route /login", async () => {
    const req = new NextRequest("http://localhost/login");
    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("passes through static and internal next assets", async () => {
    const req = new NextRequest("http://localhost/_next/static/chunk.js");
    const res = await proxy(req);
    expect(res.status).toBe(200);
  });

  it("passes through public health check route /api/health without authentication", async () => {
    const req = new NextRequest("http://localhost/api/health");
    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("allows access with valid session token in cookie and sets header attributes", async () => {
    vi.mocked(validateSession).mockResolvedValue({
      sub: "123",
      username: "admin_user",
      name: "Admin User",
      role: Role.ADMIN,
      factory_id: 5,
    });

    const req = new NextRequest("http://localhost/projects/centers");
    req.cookies.set("session_token", "valid-session-token");

    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("allows access with valid Bearer session token and sets header attributes", async () => {
    vi.mocked(validateSession).mockResolvedValue({
      sub: "123",
      username: "admin_user",
      name: "Admin User",
      role: Role.ADMIN,
      factory_id: 5,
    });

    const req = new NextRequest("http://localhost/api/centers", {
      headers: {
        Authorization: "Bearer valid-bearer-session",
      },
    });

    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("redirects to /login on page requests when session is invalid or missing", async () => {
    vi.mocked(validateSession).mockResolvedValue(null);

    const req = new NextRequest("http://localhost/projects/centers");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("returns 401 on API requests when session is invalid or missing", async () => {
    vi.mocked(validateSession).mockResolvedValue(null);

    const req = new NextRequest("http://localhost/api/centers");
    const res = await proxy(req);
    expect(res.status).toBe(401);
  });

  it("passes through POST /api/entries with Basic Auth without session token", async () => {
    const req = new NextRequest("http://localhost/api/entries", {
      method: "POST",
      headers: {
        Authorization: "Basic cGkxOmhhcmR3YXJlMTIz",
        "Content-Type": "multipart/form-data; boundary=----WebKitFormBoundary",
      },
    });

    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("passes through POST /api/entries with multipart/form-data without session token", async () => {
    const req = new NextRequest("http://localhost/api/entries", {
      method: "POST",
      headers: {
        "Content-Type": "multipart/form-data; boundary=----WebKitFormBoundary",
      },
    });

    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("passes through /api/data/weighments and /api/data/entries routes without session token", async () => {
    const reqWeighments = new NextRequest("http://localhost/api/data/weighments");
    const resWeighments = await proxy(reqWeighments);
    expect(resWeighments.status).toBe(200);
    expect(resWeighments.headers.get("location")).toBeNull();

    const reqEntries = new NextRequest("http://localhost/api/data/entries");
    const resEntries = await proxy(reqEntries);
    expect(resEntries.status).toBe(200);
    expect(resEntries.headers.get("location")).toBeNull();
  });

  it("lets the web app manifest through without a session (browsers fetch it without cookies)", async () => {
    const res = await proxy(new NextRequest("http://localhost/manifest.webmanifest"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });

  it("lets the offline page through without a session, so it isn't stored as the login page", async () => {
    const res = await proxy(new NextRequest("http://localhost/offline.html"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
    expect(validateSession).not.toHaveBeenCalled();
  });

  it("lets the push dispatch webhook through without a session", async () => {
    const res = await proxy(
      new NextRequest("http://localhost/api/push/dispatch", { method: "POST" }),
    );
    expect(res.status).toBe(200);
  });
});
