import test from "node:test";
import assert from "node:assert/strict";
import { checkRegistration } from "../lib/auth/registration.ts";

for (const provider of ["email", "google"]) {
  const base = { email: "example@example.invalid", accepted: true, provider };
  const check = (birthDate, change = {}, now = "2026-12-28") =>
    checkRegistration({ ...base, birthDate, ...change }, new Date(now + "T00:00:00Z"));
  test(provider + " uses the actual birthday", () => {
    assert.equal(check("2008-12-28"), null);
    assert.equal(check("2008-12-27"), null);
    assert.match(check("2008-12-29"), /at least 18/);
    assert.match(check("2008-02-29", {}, "2026-02-28"), /at least 18/);
    assert.equal(check("2008-02-29", {}, "2026-03-01"), null);
    assert.equal(check("2006-03-01", {}, "2024-02-29") !== null, true);
  });
  test(provider + " requires valid input and explicit terms", () => {
    for (const v of [null, undefined, false, 1, [], "", "2027-01-01", "2000-04-31", "1900-02-29", "0000-02-01", "2006-01-01Z"]) assert.ok(check(v));
    for (const accepted of [false, null, undefined, "true", 1]) assert.ok(check("2001-01-01", { accepted }));
    assert.ok(check("2000-01-01", { email: "" }));
    assert.ok(check("2000-01-01", { provider: "other" }));
  });
}
