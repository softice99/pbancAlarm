import assert from "node:assert/strict";
import { cronMatchesAt } from "../lib/cron";
import { cronToForm, describeCron, formToCron } from "../lib/schedule";

const cases: [string, boolean, string][] = [
  ["*/5 * * * *", true, "매시간 05분 단위"],
  ["*/30 * * * *", true, "30분 단위"],
  ["0 * * * *", true, "한 시간마다"],
  ["5 * * * *", true, "매시 05분"],
  ["*/10 * * * *", true, "10분 단위"],
  ["0 9 * * 1-5", true, "평일 9시 00분"],
  ["*/5 * * * *", false, "자동 조회 끔"],
];

for (const [cron, auto, label] of cases) {
  assert.equal(describeCron(cron, auto), label, `${cron} → ${label}`);
}

for (const cron of ["*/5 * * * *", "*/30 * * * *", "0 * * * *", "5 * * * *", "0 9 * * 1-5", "0,15,30,45 * * * *"]) {
  const form = cronToForm(cron, true);
  assert.equal(formToCron(form), cron, `roundtrip ${cron}`);
}

const noonKst = new Date("2026-12-10T12:00:00Z");
assert.equal(cronMatchesAt("*/5 * * * *", noonKst), true);
assert.equal(cronMatchesAt("1 * * * *", noonKst), false);
assert.equal(cronMatchesAt("0 21 * * *", noonKst), true);

console.log("schedule ok");
