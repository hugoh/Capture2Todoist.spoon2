// @ts-check
const util = require("util");
const { name } = require("./spoon.json");
const { createLog } = require("./lib/vendor/hs2-kit.js");

// Electron, Chrome and Firefox can build their accessibility tree asynchronously, once asked to.
const TREE_DELAY = 1;
const MAX_DEPTH = 25;

const { warn } = createLog(name);

/** @type {HSTimer | null} */
let retry = null;

/**
 * @typedef {object} Source
 * @property {(url: string) => boolean} accepts Whether a page can be captured.
 * @property {boolean} lazy Whether the app may only expose its page once asked to.
 * @property {string} missing The alert when there is no such page.
 */

// A message URL ends in <thread id>.<message id>; a list or search view doesn't.
/** @param {string} url */
function isMessageURL(url) {
  const path = /^https:\/\/app\.fastmail\.com(\/mail\/[^?#]*)/.exec(url)?.[1];
  return path !== undefined && /\/[\w-]+\.[\w-]+$/.test(path);
}

/** @param {string} url */
const isWebURL = (url) => /^https?:\/\//.test(url);

/** @type {Partial<Record<string, Source>>} */
const sources = {
  "com.fastmail.mac.Fastmail": {
    accepts: isMessageURL,
    lazy: true,
    missing: "No Fastmail message open",
  },
  "com.apple.Safari": {
    accepts: isWebURL,
    lazy: false,
    missing: "No web page open",
  },
};

for (const id of ["org.mozilla.firefox", "com.google.Chrome"]) {
  sources[id] = { accepts: isWebURL, lazy: true, missing: "No web page open" };
}

// Breadth first: the page is near the top of the tree, and each level costs a
// round trip to the app, so a deep branch beside it is not walked first. A
// page's own tree can be huge, so a rejected web area is not walked at all.
/**
 * @param {HSAXElement} root
 * @param {Source} source
 */
function findPage(root, source) {
  let level = [root];
  let found = false;
  for (let depth = 0; level.length > 0 && depth <= MAX_DEPTH; depth++) {
    const webAreas = level.filter((element) => element.role === "AXWebArea");
    for (const webArea of webAreas) {
      found = true;
      const url = pageURL(webArea, source);
      if (source.accepts(url)) return { found, page: { webArea, url } };
    }
    level = level
      .filter((element) => element.role !== "AXWebArea")
      .flatMap((element) => element.children());
  }
  return { found, page: null };
}

/**
 * hs.ax returns AXURL as an NSURL with no properties; util.inspect() prints its
 * address. Relies on how HS2 formats native objects, so anything unexpected
 * fails the source's accepts() instead of making a bad task.
 * @param {unknown} value
 */
const urlText = (value) =>
  typeof value === "string" ? value : util.inspect(value);

/**
 * The page's URL: AXURL, or else the AXDocument string Chromium also sets, in
 * case AXURL is not an NSURL that util.inspect() reads.
 * @param {HSAXElement} webArea
 * @param {Source} source
 */
function pageURL(webArea, source) {
  const url = urlText(webArea.attributeValue("AXURL"));
  if (source.accepts(url)) return url;
  const document = webArea.attributeValue("AXDocument");
  return typeof document === "string" && source.accepts(document)
    ? document
    : url;
}

/** @param {string} param */
const isTracking = (param) => /^(utm_[^=]*|fbclid|gclid)(=|$)/.test(param);

/** @param {string} url */
const withoutTracking = (url) =>
  url.replace(/^([^?#]*)\?([^#]*)/, (_, base, query) => {
    const kept = query
      .split("&")
      .filter((/** @type {string} */ param) => !isTracking(param));
    return kept.length > 0 ? `${base}?${kept.join("&")}` : base;
  });

// encodeURIComponent leaves !'()* alone, and ")" would end the Markdown link.
/** @param {string} text */
const encode = (text) =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

// A folder in the link would make it "not found" once the message is moved, so
// point it at a search that matches all mail.
/** @param {string} url */
const permalink = (url) =>
  url.replace(/\/mail\/[^?#]*\//, "/mail/search:after%3A1970-01-01/");

/** @param {string} url */
function describe(url) {
  if (isMessageURL(url)) return `[Open in Fastmail](${permalink(url)})`;
  // A bare ")" would end the Markdown link.
  const target = withoutTracking(url)
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
  return `[Open page](${target})`;
}

/** @param {{ webArea: HSAXElement, url: string }} page */
function openQuickAdd({ webArea, url }) {
  // Fastmail and Chrome put the title in AXTitle, Safari and Firefox in AXDescription.
  const title =
    webArea.attributeValue("AXTitle") ||
    webArea.attributeValue("AXDescription") ||
    url;
  hs.urlevent.openURL(
    `todoist://openquickadd?content=${encode(String(title))}&description=${encode(describe(url))}`,
  );
}

/**
 * @param {HSApplication} app
 * @param {Source} source
 * @param {boolean} mayRetry
 */
function captureFrom(app, source, mayRetry) {
  const window = app.focusedWindow ?? app.mainWindow;
  const root = window && hs.ax.windowElement(window);
  const { found, page } = root
    ? findPage(root, source)
    : { found: false, page: null };
  if (!found && mayRetry) {
    hs.ax
      .applicationElement(app)
      ?.setAttributeValue("AXManualAccessibility", true);
    retry = hs.timer.doAfter(TREE_DELAY, () => captureFrom(app, source, false));
    return;
  }
  if (!page) {
    if (found) warn(source.missing);
    hs.ui.alert(source.missing).show();
    return;
  }
  openQuickAdd(page);
}

/**
 * Turns what's open in the frontmost app into a Todoist task: the message open
 * in the Fastmail app, or the page open in Safari, Firefox or Chrome. It opens Todoist's quick add
 * with the title as the task and a link back as its description. Nothing is
 * saved until you confirm it in Todoist. Hammerspoon needs Accessibility
 * permission.
 * @namespace Capture2Todoist
 */
const Capture2Todoist = {
  /** Opens Todoist's quick add, pre-filled from the frontmost app. */
  capture() {
    retry?.stop();
    const app = hs.application.frontmost();
    const source = app?.bundleID ? sources[app.bundleID] : undefined;
    if (app && source) captureFrom(app, source, source.lazy);
    else hs.ui.alert("Nothing to capture in this app").show();
    return Capture2Todoist;
  },

  /** Cancels a pending capture. */
  stop() {
    retry?.stop();
    retry = null;
    return Capture2Todoist;
  },

  /** Actions for `bindHotkeys()`. */
  bindings: {
    capture: () => {
      Capture2Todoist.capture();
    },
  },

  /** The hotkeys that `hotkeys: "default"` binds. */
  defaultHotkeys: {
    capture: [["ctrl", "alt", "cmd"], "i"],
  },
};

module.exports = Capture2Todoist;
