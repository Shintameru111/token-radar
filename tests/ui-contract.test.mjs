import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../dashboard/app.js");
const css = read("../dashboard/app.css");
const version = app.match(/var APP_VERSION = '([^']+)'/)?.[1];

test("both entry points use the current app version and supplied WebP favicon", () => {
  assert.ok(version, "dashboard must declare APP_VERSION");

  const entries = [
    { path: "../index.html", icon: "assets/resignal-logo.webp" },
    { path: "../dashboard/index.html", icon: "../assets/resignal-logo.webp" }
  ];

  for (const entry of entries) {
    const html = read(entry.path);
    assert.match(html, new RegExp("app\\.css\\?v=" + version), entry.path + " CSS cache version");
    assert.match(html, new RegExp("app\\.js\\?v=" + version), entry.path + " JS cache version");
    assert.ok(
      html.includes('rel="icon" type="image/webp" href="' + entry.icon + '?v=' + version + '"'),
      entry.path + " must use the supplied WebP favicon"
    );
    assert.ok(
      html.includes('rel="apple-touch-icon" href="' + entry.icon + '?v=' + version + '"'),
      entry.path + " must use the supplied touch icon"
    );
  }
});

test("sidebar and About page use the supplied ReSignal logo asset", () => {
  assert.ok(app.includes("new URL('../assets/resignal-logo.webp', document.currentScript.src)"));
  assert.ok(app.includes("class: 'brand-mark', html: '<img src=\\"' + BRAND_LOGO_URL"));
  assert.ok(app.includes('alt="ReSignal by RemuStudio"'));
});

test("Feedback & Privacy heading and description share the existing action inset", () => {
  assert.ok(app.includes("panel('Feedback and privacy'"));
  assert.ok(app.includes("text:'Open GitHub issues'"));

  assert.ok(
    css.includes(".page-help .help-panel:last-child > .panel-head { padding-left: 26px !important; }"),
    "desktop heading inset must match the original action edge"
  );
  assert.ok(
    css.includes(".page-help .help-panel:last-child .feedback-content { padding-left: 26px !important; }"),
    "desktop feedback content must use the same inset"
  );
  assert.ok(
    css.includes(".page-help .help-panel:last-child > .panel-head { padding-left: 16px !important; }"),
    "mobile heading inset must remain consistent"
  );
  assert.ok(
    css.includes(".page-help .help-panel:last-child .feedback-content { padding-left: 16px !important; }"),
    "mobile feedback content must use the same inset"
  );
  assert.ok(css.includes(".page-help .help-panel:last-child .feedback-actions { margin-left: 0 !important; }"));
});
