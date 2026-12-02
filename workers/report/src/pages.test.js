import assert from "node:assert/strict";
import test from "node:test";
import { acceptTrafficResult, beaconSiteTag, buildTrafficQuery } from "./data.js";
import { canonicalSitePath, pageLabel, selectTopPages } from "./pages.js";

const SEPTEMBER_GROUPS = [
  { path: "/", count: 1290, sampleInterval: 10 },
  { path: "/itm/Bore-Cylinder-53-5mm-Piston-Kit-Fits-Honda-Dio-Vision/676969", count: 40, sampleInterval: 10 },
  { path: "/itm/6-Pin-Tail-Light-Connector-Pigtail-Plug-Fits-2005/634364", count: 40, sampleInterval: 10 },
  { path: "/contact", count: 30, sampleInterval: 10 },
  { path: "/itm/Pazoma-Enduro-LED-Headlight-Fairing-Dirt-Bike-Universal-Fit/1393856", count: 20, sampleInterval: 10 },
  { path: "/itm/Bushing-Fits-Nissan-D21-Pathfinder-Pickup-Direct/634657", count: 20, sampleInterval: 10 }
];

test("september report drops scanner paths and keeps the homepage", () => {
  assert.deepEqual(selectTopPages(SEPTEMBER_GROUPS), [{ path: "/", count: 1290 }]);
});

test("exact thousand counts from one or two coarse samples are dropped", () => {
  const top = selectTopPages([
    { path: "/", count: 8400, sampleInterval: 10 },
    { path: "/erbjudande", count: 1000, sampleInterval: 1000 },
    { path: "/kontakt", count: 2000, sampleInterval: 1000 },
    { path: "/dagens-lunch", count: 50, sampleInterval: 10 }
  ]);
  assert.deepEqual(top, [
    { path: "/", count: 8400 },
    { path: "/dagens-lunch", count: 50 }
  ]);
});

test("the same page is merged across path variants before the sample check", () => {
  const top = selectTopPages([
    { path: "/erbjudande", count: 1000, sampleInterval: 1000 },
    { path: "/erbjudande.html", count: 1000, sampleInterval: 1000 },
    { path: "/erbjudande/", count: 1000, sampleInterval: 1000 }
  ]);
  assert.deepEqual(top, [{ path: "/erbjudande", count: 3000 }]);
});

test("paths are canonicalized before they are labeled", () => {
  assert.equal(canonicalSitePath("/erbjudande.html?utm=kampanj"), "/erbjudande");
  assert.equal(canonicalSitePath("/kontakt/"), "/kontakt");
  assert.equal(canonicalSitePath("/itm/not-a-page"), null);
  assert.equal(pageLabel("/dagens-lunch"), "Lunch");
  assert.equal(pageLabel("/#meny"), "Menyn");
});

test("traffic query counts every human pageview and limits the page list", () => {
  const query = buildTrafficQuery(
    {
      CF_ACCOUNT_ID: "account",
      RUM_SITE_TAG: "site",
      RUM_HOST_FILTER: "sinlapa.se,www.sinlapa.se"
    },
    { start: "2026-11-01", end: "2026-11-30" },
    { siteTag: "c1c5f248454d426b87c5ee0dcf324cd0" }
  );
  const [totals, pages] = query.split("pages:");
  assert.match(query, /siteTag: "c1c5f248454d426b87c5ee0dcf324cd0"/);
  assert.doesNotMatch(query, /siteTag: "site"/);
  assert.match(totals, /bot: 0/);
  assert.doesNotMatch(totals, /requestPath_in/);
  assert.match(pages, /requestPath_in: \["\/", "\/index\.html"/);
  assert.match(query, /requestHost_in: \["sinlapa\.se", "www\.sinlapa\.se"\]/);
  assert.match(query, /avg \{ sampleInterval \}/);
  assert.match(query, /orderBy: \[count_DESC\]/);
  assert.match(pages, /rumPageloadEventsAdaptiveGroups\(limit: 40/);
  assert.doesNotMatch(query, /\/itm\//);
  assert.doesNotMatch(query, /\/contact/);
});

test("the beacon token on the live page is the analytics site", () => {
  const html = `<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "c1c5f248454d426b87c5ee0dcf324cd0"}'></script>`;
  assert.equal(beaconSiteTag(html), "c1c5f248454d426b87c5ee0dcf324cd0");
  assert.equal(beaconSiteTag("<html></html>"), "");
});

test("a strict query that returns zero visits is not accepted as the result", () => {
  assert.equal(acceptTrafficResult({ pageViews: 0 }, 0, 3), false);
  assert.equal(acceptTrafficResult({ pageViews: 1200 }, 0, 3), true);
  assert.equal(acceptTrafficResult({ pageViews: 0 }, 2, 3), true);
});
