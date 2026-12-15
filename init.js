// @ts-check
const util = require("util");
const { name } = require("./spoon.json");
const { createLog } = require("./lib/vendor/hs2-kit.js");

const BUNDLE_ID = "com.fastmail.mac.Fastmail";
// Electron builds its accessibility tree asynchronously once asked to.
const TREE_DELAY = 1;
const MAX_DEPTH = 25;

const { warn } = createLog(name);

/** @type {HSTimer | null} */
let retry = null;

// Breadth first: the page is near the top of the tree, and each level costs a
// round trip to Fastmail, so a deep branch beside it is not walked first.
/** @param {HSAXElement} root @returns {HSAXElement | null} */
function findWebArea(root) {
  let level = [root];
  for (let depth = 0; level.length > 0 && depth <= MAX_DEPTH; depth++) {
    const found = level.find((element) => element.role === "AXWebArea");
    if (found) return found;
    level = level.flatMap((element) => element.children());
  }
  return null;
}

/**
 * hs.ax returns AXURL as an NSURL with no properties; util.inspect() prints its
 * address. Relies on how HS2 formats native objects, so anything unexpected
 * fails isMessageURL() instead of making a bad task.
 * @param {unknown} value
 */
const urlText = (value) =>
  typeof value === "string" ? value : util.inspect(value);

/**
 * The page's URL: AXURL, or else the AXDocument string Chromium also sets, in
 * case AXURL is not an NSURL that util.inspect() reads.
 * @param {HSAXElement} webArea
 */
function pageURL(webArea) {
  const url = urlText(webArea.attributeValue("AXURL"));
  if (isMessageURL(url)) return url;
  const document = webArea.attributeValue("AXDocument");
  return typeof document === "string" && isMessageURL(document)
    ? document
    : url;
}

// A message URL ends in <thread id>.<message id>; a list or search view doesn't.
/** @param {string} url */
function isMessageURL(url) {
  const path = /^https:\/\/app\.fastmail\.com(\/mail\/[^?#]*)/.exec(url)?.[1];
  return path !== undefined && /\/[\w-]+\.[\w-]+$/.test(path);
}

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

/**
 * @param {string} subject
 * @param {string} url
 */
function openQuickAdd(subject, url) {
  const description = `[Open in Fastmail](${url})`;
  hs.urlevent.openURL(
    `todoist://openquickadd?content=${encode(subject)}&description=${encode(description)}`,
  );
}

/**
 * @param {HSApplication} app
 * @param {boolean} mayRetry
 */
function captureFrom(app, mayRetry) {
  const window = app.focusedWindow ?? app.mainWindow;
  const root = window && hs.ax.windowElement(window);
  const webArea = root && findWebArea(root);
  if (!webArea && mayRetry) {
    hs.ax
      .applicationElement(app)
      ?.setAttributeValue("AXManualAccessibility", true);
    retry = hs.timer.doAfter(TREE_DELAY, () => captureFrom(app, false));
    return;
  }
  const url = webArea ? pageURL(webArea) : "";
  if (!webArea || !isMessageURL(url)) {
    if (webArea) warn("The page open in Fastmail is not a message");
    hs.ui.alert("No Fastmail message open").show();
    return;
  }
  openQuickAdd(String(webArea.attributeValue("AXTitle") ?? ""), permalink(url));
}

/**
 * Turns the message open in the Fastmail app into a Todoist task: it opens
 * Todoist's quick add with the subject as the task and a link back to the message
 * as its description. Nothing is saved until you confirm it in Todoist.
 * Hammerspoon needs Accessibility permission.
 * @namespace Fastmail2Todoist
 */
const Fastmail2Todoist = {
  /** Opens Todoist's quick add, pre-filled from the message open in Fastmail. */
  capture() {
    retry?.stop();
    const app = hs.application.matchingBundleID(BUNDLE_ID);
    if (app) captureFrom(app, true);
    else hs.ui.alert("Fastmail is not running").show();
    return Fastmail2Todoist;
  },

  /** Cancels a pending capture. */
  stop() {
    retry?.stop();
    retry = null;
    return Fastmail2Todoist;
  },

  /** Actions for `bindHotkeys()`. */
  bindings: {
    capture: () => {
      Fastmail2Todoist.capture();
    },
  },

  /** The hotkeys that `hotkeys: "default"` binds. */
  defaultHotkeys: {
    capture: [["ctrl", "alt", "cmd"], "i"],
  },
};

module.exports = Fastmail2Todoist;
