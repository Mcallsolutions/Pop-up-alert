// Datas no fuso da operacao (MONITOR_TIME_ZONE, padrao America/Sao_Paulo).
//
// collected_at e gravado como "2026-09-15T21:40:05-03:00": hora local com o
// offset. Os relatorios filtram o dia por substr(collected_at, 1, 10), entao a
// data gravada precisa ser a do fuso da operacao — em UTC, uma coleta das 21h
// cairia no dia seguinte.

const { getBusinessHours, getTimeZone } = require("../config/monitoring");

function readParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });

  return Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
}

function toZonedIso(date = new Date(), timeZone = getTimeZone()) {
  const parts = readParts(date, timeZone);
  const local = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second)
  );
  const offsetMinutes = Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);

  return `${local}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// "08:15" no fuso da operacao, como o painel do MTalk mostra.
function formatTime(date, timeZone = getTimeZone()) {
  if (!date) return "";
  const parts = readParts(date, timeZone);
  return `${parts.hour}:${parts.minute}`;
}

// Minutos desde a meia-noite no fuso da operacao (08:15 = 495).
function minutesOfDay(date, timeZone = getTimeZone()) {
  const parts = readParts(date, timeZone);
  return Number(parts.hour) * 60 + Number(parts.minute);
}

// Expediente em vigor em `date` (BUSINESS_HOURS_FROM/TO, inicio inclusivo e fim
// exclusivo; janela que atravessa a meia-noite tambem funciona).
//   open: dentro do expediente.
//   openedAt: Date em que o expediente corrente abriu (null fora dele ou com o
//   dia todo liberado). Serve de piso para o tempo parado.
function getBusinessWindow(date = new Date(), timeZone = getTimeZone()) {
  const { fromMinutes, toMinutes, allDay } = getBusinessHours();
  if (allDay) {
    return { open: true, openedAt: null };
  }

  const current = minutesOfDay(date, timeZone);
  const open = fromMinutes < toMinutes ? current >= fromMinutes && current < toMinutes : current >= fromMinutes || current < toMinutes;
  if (!open) {
    return { open: false, openedAt: null };
  }

  const sinceOpening = (current - fromMinutes + 24 * 60) % (24 * 60);
  return { open: true, openedAt: new Date(Math.floor(date.getTime() / 60000) * 60000 - sinceOpening * 60000) };
}

function pad(value) {
  return String(value).padStart(2, "0");
}

module.exports = {
  formatTime,
  getBusinessWindow,
  minutesOfDay,
  toZonedIso
};
