import assert from "node:assert/strict";
import { coveredIds, releasableIds } from "./coverage";

const d = (day: number) => new Date(2026, 10, day, 7); // nov/2026, 7h
const pkg = (credits: number, expiresDay: number) => ({
  creditsRemaining: credits,
  expiresAt: d(expiresDay),
});
const res = (id: string, day: number) => ({ id, startAt: d(day) });

// 2 créditos e 3 reservas -> cobre as 2 mais próximas
assert.deepEqual(
  [
    ...coveredIds([pkg(2, 30)], [res("c", 20), res("a", 5), res("b", 10)]),
  ].sort(),
  ["a", "b"],
);

// pacote vence antes da aula -> não cobre
assert.equal(coveredIds([pkg(5, 8)], [res("a", 10)]).size, 0);

// 2 pacotes: o que vence antes é usado primeiro e o outro sobra pra aula seguinte
assert.deepEqual(
  [...coveredIds([pkg(1, 30), pkg(1, 6)], [res("a", 5), res("b", 20)])].sort(),
  ["a", "b"],
);

// Troca: 2 créditos presos em a e b. Aula nova antes, no meio ou depois: qualquer uma das duas paga
const held = [res("a", 5), res("b", 10)];
for (const day of [3, 7, 20])
  assert.deepEqual(releasableIds([pkg(2, 30)], held, d(day)), ["a", "b"]);

// Pacote não vale na data nova, ou não há crédito nenhum: trocar não resolve
assert.deepEqual(releasableIds([pkg(2, 15)], held, d(20)), []);
assert.deepEqual(releasableIds([], held, d(20)), []);

// 2 pacotes: "a" usa o que vence dia 6, que não vale no dia 20. Só "b" paga a aula nova
assert.deepEqual(releasableIds([pkg(1, 6), pkg(1, 30)], held, d(20)), ["b"]);

// "b" já estava sem crédito: cancelar ela não paga nada, e o crédito de "a" iria para "b"
assert.deepEqual(releasableIds([pkg(1, 30)], held, d(20)), []);

console.log("coverage: ok");
