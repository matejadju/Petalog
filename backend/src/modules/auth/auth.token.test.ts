import { randomBytes } from "node:crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { signToken, verifyToken } from "./auth.token.js";

const testSecret = randomBytes(32).toString("hex");

describe("signToken", () => {
  it("contains the user id and role and expires after 8 hours", () => {
    const token = signToken({ userId: 7, role: "OWNER" }, testSecret);
    const payload = jwt.verify(token, testSecret) as JwtPayload;

    expect(payload.userId).toBe(7);
    expect(payload.role).toBe("OWNER");
    expect(payload.exp! - payload.iat!).toBe(8 * 60 * 60);
  });
});

describe("verifyToken", () => {
  it("returns the payload of a valid token", () => {
    const token = signToken({ userId: 7, role: "OWNER" }, testSecret);

    expect(verifyToken(token, testSecret)?.userId).toBe(7);
  });

  it("rejects a token signed with another secret", () => {
    const otherSecret = randomBytes(32).toString("hex");
    const token = signToken({ userId: 7, role: "OWNER" }, otherSecret);

    expect(verifyToken(token, testSecret)).toBeNull();
  });

  it("rejects an expired token", () => {
    const token = jwt.sign({ userId: 7, role: "OWNER" }, testSecret, { expiresIn: -1 });

    expect(verifyToken(token, testSecret)).toBeNull();
  });

  it("rejects a malformed token", () => {
    expect(verifyToken("not-a-token", testSecret)).toBeNull();
  });
});
