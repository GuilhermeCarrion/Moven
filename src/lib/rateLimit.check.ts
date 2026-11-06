import assert from "node:assert";
import { rateLimit } from "./rateLimit";

for (let i = 0; i < 3; i++) assert.equal(rateLimit("ip-a", 3, 60_000).allowed, true);

const blocked = rateLimit("ip-a", 3, 60_000);
assert.equal(blocked.allowed, false); // passou do limite: bloqueia
assert.ok(blocked.retryAfterSec > 0);
assert.equal(rateLimit("ip-b", 3, 60_000).allowed, true); // outro IP não é afetado
assert.equal(rateLimit("ip-c", 3, -1).allowed, true); // janela vencida: reinicia
assert.equal(rateLimit("ip-c", 3, 60_000).allowed, true);

console.log("rateLimit: ok");
