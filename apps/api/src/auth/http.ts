import { timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import type { Db } from "mongodb";
import { authRepository, ABSOLUTE_MS } from "./repository.js";
import { authService } from "./service.js";

export interface AuthOptions {
  webOrigin: string;
  sessionSecret: string;
  cookieSecure: boolean;
  now?: () => number;
}
export function createAdminAuth(database: Db, options: AuthOptions) {
  if (options.sessionSecret.length < 32)
    throw new Error("A private session secret is required");
  const origin = new URL(options.webOrigin);
  if (
    !options.cookieSecure &&
    (origin.protocol !== "http:" ||
      !["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname))
  )
    throw new Error(
      "Insecure cookies require an HTTP loopback frontend origin",
    );
  const service = authService(authRepository(database), {
    secret: options.sessionSecret,
    now: options.now ?? Date.now,
  });
  const cookieName = `nutdeli_admin_${database.databaseName}`;
  const cookieOptions = {
    httpOnly: true,
    secure: options.cookieSecure,
    sameSite: "lax" as const,
    path: "/",
  };
  const fail = (
    response: Response,
    status: number,
    code: string,
    message: string,
  ) => {
    response.status(status).json({ error: { code, message } });
  };
  const audit = (event: string) => console.info(JSON.stringify({ event }));
  const tokenFrom = (request: Request) => {
    const cookies = (request.headers.cookie ?? "")
      .split(";")
      .map((part) => part.trim().split("="));
    const matches = cookies.filter(([name]) => name === cookieName);
    const token = matches.length === 1 ? matches[0]?.[1] : undefined;
    return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
  };
  function trustedOrigin(request: Request) {
    const supplied = request.get("Origin");
    if (supplied) return supplied === options.webOrigin;
    try {
      return new URL(request.get("Referer") ?? "").origin === options.webOrigin;
    } catch {
      return false;
    }
  }
  const login: RequestHandler = async (request, response) => {
    response.set("Cache-Control", "no-store");
    if (
      !trustedOrigin(request) ||
      request.get("X-CSRF-Token") !== "login" ||
      !request.is("application/json")
    ) {
      fail(response, 403, "CSRF_REJECTED", "Yêu cầu không hợp lệ.");
      return;
    }
    const result = await service.login(
      request.body,
      request.ip ?? "unknown",
      tokenFrom(request),
    );
    if (result.kind === "limited") {
      audit("admin_login_limited");
      response.set("Retry-After", "900");
      fail(
        response,
        429,
        "LOGIN_LIMITED",
        "Không thể đăng nhập. Vui lòng thử lại sau.",
      );
      return;
    }
    if (result.kind === "invalid") {
      audit("admin_login_failed");
      fail(response, 401, "LOGIN_FAILED", "Thông tin đăng nhập không đúng.");
      return;
    }
    response.cookie(cookieName, result.token, {
      ...cookieOptions,
      maxAge: ABSOLUTE_MS,
    });
    audit("admin_login_succeeded");
    response.json({
      admin: { username: result.username },
      csrfToken: result.csrfToken,
    });
  };
  const requireAdmin: RequestHandler = async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    const authorization = await service.authorize(tokenFrom(request));
    if (!authorization) {
      response.clearCookie(cookieName, cookieOptions);
      fail(response, 401, "AUTH_REQUIRED", "Vui lòng đăng nhập quản trị.");
      return;
    }
    const { admin, session } = authorization;
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const supplied = request.get("X-CSRF-Token") ?? "";
      if (
        !trustedOrigin(request) ||
        !/^[a-f0-9]{64}$/.test(supplied) ||
        !timingSafeEqual(Buffer.from(supplied), Buffer.from(session.csrfToken))
      ) {
        fail(response, 403, "CSRF_REJECTED", "Yêu cầu không hợp lệ.");
        return;
      }
    }
    if (!(await service.touch(session))) {
      fail(response, 401, "AUTH_REQUIRED", "Vui lòng đăng nhập quản trị.");
      return;
    }
    response.locals.admin = {
      id: admin._id,
      username: admin.username,
      authVersion: admin.authVersion,
    };
    response.locals.adminSession = session;
    next();
  };
  const session: RequestHandler = (_request, response) => {
    response.json({
      admin: { username: response.locals.admin.username },
      csrfToken: response.locals.adminSession.csrfToken,
    });
  };
  const logout: RequestHandler = async (_request, response) => {
    await service.logout(response.locals.admin.id);
    response.clearCookie(cookieName, cookieOptions);
    audit("admin_logout");
    response.status(204).end();
  };
  const changePassword: RequestHandler = async (request, response) => {
    const result = await service.changePassword(
      response.locals.admin.id,
      response.locals.admin.authVersion,
      request.body,
    );
    if (result.kind === "invalid") {
      fail(
        response,
        400,
        "INVALID_PASSWORD",
        "Mật khẩu mới phải có từ 12 đến 128 ký tự. Vui lòng kiểm tra dữ liệu.",
      );
      return;
    }
    if (result.kind === "incorrect") {
      audit("admin_password_change_failed");
      fail(
        response,
        400,
        "CURRENT_PASSWORD_INCORRECT",
        "Mật khẩu hiện tại không đúng.",
      );
      return;
    }
    if (result.kind === "expired") {
      response.clearCookie(cookieName, cookieOptions);
      fail(response, 401, "AUTH_REQUIRED", "Vui lòng đăng nhập quản trị.");
      return;
    }
    response.clearCookie(cookieName, cookieOptions);
    audit("admin_password_changed");
    response.status(204).end();
  };
  return { login, requireAdmin, session, logout, changePassword };
}
