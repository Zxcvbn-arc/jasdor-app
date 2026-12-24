import test from "node:test";
import assert from "node:assert/strict";
import {
  generateRandomToken,
  hashPassword,
  sha256Hex,
  timingSafeEqualString,
  verifyPassword,
} from "../src/lib/adminCrypto.ts";

test("hashPassword and verifyPassword accept correct password and reject wrong password", () => {
  const hash = hashPassword("rahasia-super-aman-123");
  assert.match(hash, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.equal(verifyPassword("rahasia-super-aman-123", hash), true);
  assert.equal(verifyPassword("salah-password", hash), false);
  assert.equal(verifyPassword("rahasia-super-aman-123", "invalid"), false);
});

test("timingSafeEqualString matches exact strings and rejects mismatches", () => {
  const token = generateRandomToken(16);
  assert.equal(timingSafeEqualString(token, token), true);
  assert.equal(timingSafeEqualString(token, `${token}x`), false);
  assert.equal(timingSafeEqualString(token, "a".repeat(token.length)), false);
  assert.equal(timingSafeEqualString("", ""), false);
});

test("sha256Hex produces deterministic 64-char hex digest", () => {
  const a = sha256Hex("session-token-1");
  const b = sha256Hex("session-token-1");
  const c = sha256Hex("session-token-2");
  assert.equal(a.length, 64);
  assert.equal(a, b);
  assert.notEqual(a, c);
});
