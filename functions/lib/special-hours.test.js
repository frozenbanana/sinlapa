import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_CONFIG, normalizeConfig, specialHoursDisplay } from "./config.js";
import { buildLlmsFullTxt, buildLlmsTxt, buildRestaurantSchema } from "./seo.js";

const TODAY = "2026-12-17";

const POSTER = [
  ["2026-12-21", "Måndag 21 dec", "11–21.30"],
  ["2026-12-22", "Tisdag 22 dec", "11–21.30"],
  ["2026-12-23", "Onsdag 23 dec", "11–21.30"],
  ["2026-12-24", "Julafton 24 dec", "Stängt"],
  ["2026-12-25", "Juldagen 25 dec", "16–21.30"],
  ["2026-12-26", "Annandag jul 26 dec", "16–21.30"],
  ["2026-12-28", "Måndag 28 dec", "16–21.30"],
  ["2026-12-29", "Tisdag 29 dec", "16–21.30"],
  ["2026-12-30", "Onsdag 30 dec", "Stängt"],
  ["2026-12-31", "Nyårsafton 31 dec", "Stängt"],
  ["2027-01-01", "Nyårsdagen 1 jan", "16–21.30"],
  ["2027-01-05", "Trettondagsafton 5 jan", "11–21.30"],
  ["2027-01-06", "Trettondedag jul 6 jan", "11–21.30"]
];

const PREVIOUS_POSTER = [
  { date: "2026-12-21", label: "Måndag 21 dec", closed: false, periods: [{ open: "11:00", close: "21:30" }] },
  { date: "2026-12-22", label: "Tisdag 22 dec", closed: false, periods: [{ open: "11:00", close: "21:30" }] },
  { date: "2026-12-23", label: "Onsdag 23 dec", closed: true, periods: [] },
  { date: "2026-12-24", label: "Torsdag 24 dec", closed: true, periods: [] },
  { date: "2026-12-25", label: "Juldagen 25 dec", closed: true, periods: [] },
  { date: "2026-12-26", label: "Annandag jul 26 dec", closed: true, periods: [] },
  { date: "2026-12-31", label: "Nyårsafton 31 dec", closed: true, periods: [] },
  { date: "2027-01-01", label: "Nyårsdagen 1 jan", closed: false, periods: [{ open: "16:00", close: "21:30" }] }
];

function listed(config) {
  return config.specialHours.map((day) => [day.date, day.label, specialHoursDisplay(day)]);
}

test("holiday hours follow the poster and keep the regular week", () => {
  const storedWeek = {
    hours: {
      tuesday: {
        closed: false,
        label: "11–21 (lunch 11–14)",
        periods: [{ open: "11:00", close: "21:00" }]
      }
    },
    lunch: { title: "Lunch hos Sinlapa" }
  };

  const config = normalizeConfig(storedWeek);
  assert.deepEqual(listed(config), POSTER);
  assert.equal(config.hours.tuesday.label, "11–21 (lunch 11–14)");
  assert.equal(config.hours.tuesday.periods[0].close, "21:00");
  assert.equal(config.lunch.title, "Lunch hos Sinlapa");

  const defaults = normalizeConfig(DEFAULT_CONFIG);
  assert.deepEqual(listed(defaults), POSTER);
  assert.equal(defaults.hours.monday.closed, true);
  assert.equal(defaults.hours.monday.label, "Stängt");
  assert.equal(defaults.hours.tuesday.label, "11–21 (lunch 11–14)");
  assert.equal(defaults.hours.friday.label, "11–21.30 (lunch 11–14)");
  assert.equal(defaults.hours.saturday.label, "16–21.30");
  assert.equal(defaults.hours.sunday.label, "16–21.30");
});

test("the previous holiday poster is replaced by the updated hours", () => {
  const config = normalizeConfig({ specialHours: PREVIOUS_POSTER });
  assert.deepEqual(listed(config), POSTER);
});

test("an explicit special-hours list replaces the holiday defaults", () => {
  const config = normalizeConfig({
    specialHours: [
      { date: "2026-12-24", label: "Julafton", closed: true, periods: [] }
    ]
  });
  assert.deepEqual(listed(config), [["2026-12-24", "Julafton", "Stängt"]]);
});

test("schema and assistant text include the holidays without changing weekly hours", () => {
  const config = normalizeConfig(DEFAULT_CONFIG);
  const schema = buildRestaurantSchema(config, "https://sinlapa.se", null, TODAY);
  const weeklyTuesday = schema.openingHoursSpecification.find((spec) => spec.dayOfWeek === "Tuesday");
  assert.equal(weeklyTuesday.opens, "11:00");
  assert.equal(weeklyTuesday.closes, "21:00");
  assert.equal(schema.openingHoursSpecification.some((spec) => spec.dayOfWeek === "Monday"), false);

  const special = schema.specialOpeningHoursSpecification;
  const monday = special.find((spec) => spec.validFrom === "2026-12-21");
  assert.equal(monday.dayOfWeek, "Monday");
  assert.equal(monday.opens, "11:00");
  assert.equal(monday.closes, "21:30");

  const christmasEveEve = special.find((spec) => spec.validFrom === "2026-12-23");
  assert.equal(christmasEveEve.opens, "11:00");
  assert.equal(christmasEveEve.closes, "21:30");

  const christmas = special.find((spec) => spec.validFrom === "2026-12-25");
  assert.equal(christmas.dayOfWeek, "Friday");
  assert.equal(christmas.opens, "16:00");
  assert.equal(christmas.closes, "21:30");

  const closedDay = special.find((spec) => spec.validFrom === "2026-12-30");
  assert.equal(closedDay.opens, "00:00");
  assert.equal(closedDay.closes, "00:00");

  const newYear = special.find((spec) => spec.validFrom === "2027-01-01");
  assert.equal(newYear.dayOfWeek, "Friday");
  assert.equal(newYear.opens, "16:00");
  assert.equal(newYear.closes, "21:30");

  const epiphany = special.find((spec) => spec.validFrom === "2027-01-06");
  assert.equal(epiphany.dayOfWeek, "Wednesday");
  assert.equal(epiphany.opens, "11:00");
  assert.equal(epiphany.closes, "21:30");

  const full = buildLlmsFullTxt(config, "https://sinlapa.se", TODAY);
  assert.match(full, /Tisdag: 11–21 \(lunch 11–14\)/);
  assert.match(full, /Juldagen 25 dec: 16–21\.30/);
  assert.match(full, /Onsdag 30 dec: Stängt/);
  assert.match(full, /Nyårsdagen 1 jan: 16–21\.30/);
  assert.match(full, /Trettondedag jul 6 jan: 11–21\.30/);
  assert.match(full, /Lunch serveras vardagar 11–14/);

  const brief = buildLlmsTxt(config, "https://sinlapa.se", TODAY);
  assert.match(brief, /Särskilda öppettider:/);
  assert.match(brief, /Nyårsafton 31 dec: Stängt/);

  const after = buildRestaurantSchema(config, "https://sinlapa.se", null, "2027-01-07");
  assert.equal(after.specialOpeningHoursSpecification, undefined);
  assert.doesNotMatch(buildLlmsFullTxt(config, "https://sinlapa.se", "2027-01-07"), /Särskilda öppettider/);
});

test("the page and the script list the same holiday hours", () => {
  const html = readFileSync(new URL("../../public/index.html", import.meta.url), "utf8");
  const script = readFileSync(new URL("../../public/script.js", import.meta.url), "utf8");
  for (const [date, label, display] of POSTER) {
    assert.ok(html.includes(`<dt>${label}</dt><dd>${display}</dd>`), label);
    assert.ok(script.includes(date), date);
    assert.ok(script.includes(label), label);
  }
  assert.match(html, /<h3>Öppettider<\/h3>/);
  assert.match(html, /<h4 id="special-hours-title">Särskilda öppettider<\/h4>/);
  assert.match(html, /<dt>Tisdag–torsdag<\/dt><dd>11–21 \(lunch 11–14\)<\/dd>/);
  assert.match(html, /<dt>Lördag–söndag<\/dt><dd>16–21\.30<\/dd>/);
});
