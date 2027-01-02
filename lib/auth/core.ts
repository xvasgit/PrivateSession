import { BASE_ERROR_CODES, betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware, APIError } from "better-auth/api";
import type { PrismaClient } from "../../generated/prisma/client";
import { catatKejadian, samarkanEmail } from "../log-keamanan";
import { signInSchema, changePasswordSchema } from "./schemas";

/**
 * Headers trusted for the client IP, which keys the sign-in rate limit. Vercel
 * overwrites this one on every request, so a client cannot forge it there.
 * TRUSTED_PROXY=1 is for a host where the app is reachable only through a proxy
 * that replaces X-Forwarded-For with the client address, like nginx on the lab VM.
 * Everywhere else forwarding headers are spoofable and ignored: all clients then
 * share one bucket per path, so one client could block everybody's sign-in.
 */
export function trustedIpHeaders(env = process.env): string[] {
  if (env.VERCEL === "1") return ["x-vercel-forwarded-for"];
  return env.TRUSTED_PROXY === "1" ? ["x-forwarded-for"] : [];
}

export function createAuthentication(
  db: PrismaClient,
  secret: string,
  baseURL: string,
) {
  return betterAuth({
    appName: "PrivateSession",
    secret,
    baseURL,
    trustedOrigins: [new URL(baseURL).origin],
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 28800,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    advanced: {
      cookiePrefix: "private-session",
      useSecureCookies: process.env.NODE_ENV === "production",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { ipAddressHeaders: trustedIpHeaders() },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 10,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 10, max: 10 },
        "/change-password": { window: 10, max: 5 },
      },
    },
    user: {
      additionalFields: {
        role: {
          type: ["MEMBER", "ADMIN"],
          defaultValue: "MEMBER",
          input: false,
        },
        status: {
          type: ["ACTIVE", "DISABLED"],
          defaultValue: "ACTIVE",
          input: false,
        },
        mustChangePassword: {
          type: "boolean",
          defaultValue: true,
          input: false,
        },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const user = await db.user.findUnique({
              where: { id: session.userId },
            });
            if (!user || user.status !== "ACTIVE")
              // Same answer as a wrong password: a different text would confirm
              // that the password of a disabled account is correct.
              throw APIError.from(
                "UNAUTHORIZED",
                BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD,
              );
            return { data: session };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/email") {
          const parsed = signInSchema.safeParse(ctx.body);
          if (!parsed.success)
            throw new APIError("BAD_REQUEST", {
              message: "Check the sign-in fields.",
            });
          ctx.body.email = parsed.data.email;
        }
        if (ctx.path === "/change-password") {
          // Confirmation is validated in the HTTP boundary; repeat authoritative password rules here.
          const parsed = changePasswordSchema.safeParse({
            currentPassword: ctx.body.currentPassword,
            newPassword: ctx.body.newPassword,
            confirmation: ctx.body.newPassword,
          });
          if (!parsed.success)
            throw new APIError("BAD_REQUEST", {
              message:
                "Check the password fields; choose a different password.",
            });
          const session = ctx.context.session;
          // The built-in endpoint also authenticates its session. Status is checked again after completion.
          if (session && session.user.status !== "ACTIVE")
            throw new APIError("UNAUTHORIZED");
          ctx.body.revokeOtherSessions = true;
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (
          ctx.path === "/sign-in/email" &&
          ctx.context.returned instanceof APIError
        ) {
          // OWASP A09: masked email and status only; never the password.
          catatKejadian("login_gagal", {
            email: samarkanEmail(String(ctx.body?.email ?? "")),
            status: ctx.context.returned.statusCode,
            rute: "POST /api/auth/sign-in/email/",
          });
          return;
        }
        if (
          ctx.path !== "/change-password" ||
          ctx.context.returned instanceof APIError
        )
          return;
        const returned = ctx.context.returned;
        if (
          !returned ||
          typeof returned !== "object" ||
          !("user" in returned) ||
          !("token" in returned)
        )
          return;
        const session = ctx.context.session;
        if (!session) return;
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${session.user.id} FOR UPDATE`;
          await tx.user.update({
            where: { id: session.user.id },
            data: { mustChangePassword: false },
          });
          await tx.session.deleteMany({ where: { userId: session.user.id } });
        });
      }),
    },
    logger: { disabled: true },
    telemetry: { enabled: false },
  });
}
