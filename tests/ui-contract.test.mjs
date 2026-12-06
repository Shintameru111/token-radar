import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../source/dashboard/app.js");
const css = read("../source/dashboard/app.css");
const version = app.match(/var APP_VERSION = '([^']+)'/)?.[1];

test("both entry points use the current app version and supplied ICO favicon", () => {
  assert.ok(version, "dashboard must declare APP_VERSION");

  const entries = [
    { path: "../index.html", icon: "favicon.ico" },
    { path: "../dashboard/index.html", icon: "../favicon.ico" }
  ];

  for (const entry of entries) {
    const html = read(entry.path);
    assert.match(html, new RegExp("app\\.css\\?v=" + version), entry.path + " CSS cache version");
    assert.match(html, new RegExp("app\\.js\\?v=" + version), entry.path + " JS cache version");
    assert.ok(
      html.includes('rel="icon" type="image/x-icon" href="' + entry.icon + '?v=' + version + '"'),
      entry.path + " must use the supplied ICO favicon"
    );
  }
});

test("sidebar and About page use the supplied ReSignal logo asset", () => {
  assert.ok(app.includes("new URL('../assets/resignal-logo.webp', APP_SCRIPT.src)"));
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

test("favicon.ico is a valid Windows-compatible icon container", () => {
  const icon = readFileSync(new URL("../favicon.ico", import.meta.url));
  assert.equal(icon.readUInt16LE(0), 0, "ICO reserved header must be zero");
  assert.equal(icon.readUInt16LE(2), 1, "ICO type must be one");
  assert.ok(icon.readUInt16LE(4) >= 1, "ICO must contain at least one image");
});

test("the supplied dashboard logo is a valid WebP image", () => {
  const logo = readFileSync(new URL("../assets/resignal-logo.webp", import.meta.url));
  assert.equal(logo.toString("ascii", 0, 4), "RIFF", "logo must have a RIFF container");
  assert.equal(logo.toString("ascii", 8, 12), "WEBP", "logo must contain valid WebP data");
  assert.ok(logo.length > 1000, "logo asset must not be an empty placeholder");
});
