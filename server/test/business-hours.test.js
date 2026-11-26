const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");

const SRC = path.join(__dirname, "..", "src");

Object.assign(process.env, {
  MONITOR_TIME_ZONE: "America/Sao_Paulo",
  BUSINESS_HOURS_FROM: "08:30",
  BUSINESS_HOURS_TO: "22:00"
});

const { getBusinessWindow } = require(path.join(SRC, "services/time-zone"));
const { mapApiTicket } = require(path.join(SRC, "services/mtalk/mtalk.mapper"));

// Horario de Brasilia (UTC-3) escrito como no painel.
const at = (hhmm, day = "2026-09-15") => new Date(`${day}T${hhmm}:00-03:00`);

function apiTicket(updatedAt) {
  return {
    id: 1,
    uuid: "u-1",
    status: "open",
    updatedAt: updatedAt.toISOString(),
    contact: { name: "Cliente" },
    queue: { name: "Suporte-MIX" },
    user: { name: "Stephanie" }
  };
}

function minutesWith(updatedAt, now) {
  return mapApiTicket(apiTicket(updatedAt), { now })?.inactivityMinutes;
}

test("expediente: 08:30 abre (inclusivo) e 22:00 fecha (exclusivo)", () => {
  assert.equal(getBusinessWindow(at("08:29")).open, false);
  assert.equal(getBusinessWindow(at("08:30")).open, true);
  assert.equal(getBusinessWindow(at("21:59")).open, true);
  assert.equal(getBusinessWindow(at("22:00")).open, false);
  assert.equal(getBusinessWindow(at("03:00")).open, false);
});

test("a janela informa quando o expediente abriu", () => {
  assert.equal(getBusinessWindow(at("14:07")).openedAt.toISOString(), at("08:30").toISOString());
});

test("BUSINESS_HOURS_FROM = BUSINESS_HOURS_TO libera o dia todo", () => {
  Object.assign(process.env, { BUSINESS_HOURS_FROM: "00:00", BUSINESS_HOURS_TO: "00:00" });
  try {
    assert.equal(getBusinessWindow(at("03:00")).open, true);
    assert.equal(minutesWith(at("02:00"), at("03:00")), 60);
  } finally {
    Object.assign(process.env, { BUSINESS_HOURS_FROM: "08:30", BUSINESS_HOURS_TO: "22:00" });
  }
});

test("dentro do expediente a inatividade conta normal", () => {
  assert.equal(minutesWith(at("10:00"), at("10:20")), 20);
});

test("ticket parado desde a noite anterior comeca o expediente com zero", () => {
  const parado = at("21:00", "2026-09-14");
  assert.equal(minutesWith(parado, at("08:30")), 0);
  assert.equal(minutesWith(parado, at("08:50")), 20);
});

test("ticket parado de madrugada tambem so conta a partir da abertura", () => {
  assert.equal(minutesWith(at("03:00"), at("09:00")), 30);
});

test("fora do expediente nenhum ticket conta inatividade", () => {
  assert.equal(minutesWith(at("20:00"), at("23:00")), 0);
  assert.equal(minutesWith(at("20:00"), at("06:00", "2026-09-16")), 0);
});
