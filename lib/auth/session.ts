
import { SignJWT, jwtVerify } from "jose";

const secret = process.env.AUTH_SECRET;

if (!secret || secret.length < 32) {
  throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
}

const secretKey = new TextEncoder().encode(secret);

export type SessionPayLoad = {
  userId: string;
  role: "LANDLORD" | "TENANT" | "ADMIN";
};

const VALID_ROLES = ["LANDLORD", "TENANT", "ADMIN"] as const;

export async function createSession(payload: SessionPayLoad) {
  return new SignJWT({
    userId: payload.userId,
    role: payload.role,
  })
    .setProtectedHeader({
      alg: "HS256",
    })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey);
}

export async function verifySession(token: string) {
  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.userId !== "string" ||
      payload.userId.trim().length === 0 ||
      typeof payload.role !== "string" ||
      !VALID_ROLES.includes(
        payload.role as (typeof VALID_ROLES)[number]
      )
    ) {
      return null;
    }

    return {
      userId: payload.userId,
      role: payload.role as SessionPayLoad["role"],
    };
  } catch {
    return null;
  }
}
