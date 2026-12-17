// @ts-check
const util = require("util");
const { name } = require("./spoon.json");
const { createLog } = require("./lib/vendor/hs2-kit.js");
const apps = require("./lib/apps.json");

// Electron, Chrome and Firefox can build their accessibility tree asynchronously, once asked to.
const TREE_DELAY = 1;
const MAX_DEPTH = 25;

const { warn } = createLog(name);

/** @type {HSTimer | null} */
let retry = null;

/**
 * @typedef {object} Source An app to capture from.
 * @property {RegExp} [match] The URLs that can be captured. Default: any http(s) URL.
 * @property {string} [label] The text of the link back. Default: "Open page".
 * @property {boolean} [lazy] Whether the app may only expose its page once asked to.
 * @property {string} [missing] The alert when there is no such page. Default: "No web page open".
 */

/**
 * @typedef {object} Rewrite A link to use in place of a page's URL, whatever the app.
 * @property {RegExp} match The URLs it applies to.
 * @property {(match: RegExpExecArray) => string} url The link, from the match.
 * @property {string} [label] The text of the link back, in place of the source's.
 */

/** @param {{ match?: string } & Omit<Source, "match">} declared */
const toSource = ({ match, ...rest }) => ({
  ...rest,
  ...(match && { match: new RegExp(match) }),
});

/**
 * A declared rewrite's `url` is a template: `$1` stands for the first group of
 * `match`, as in String.replace().
 * @param {{ match: string, url: string, label?: string }} declared
 * @returns {Rewrite}
 */
function toRewrite({ match, url, label }) {
  const pattern = new RegExp(match);
  return { match: pattern, url: (m) => m.input.replace(pattern, url), label };
}

/**
 * @param {Source} source
 * @param {string} url
 */
const accepts = (source, url) =>
  url.search(source.match ?? /^https?:\/\//) !== -1;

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
      if (accepts(source, url)) return { found, page: { webArea, url } };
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
 * fails the source's match instead of making a bad task.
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
  if (accepts(source, url)) return url;
  const document = webArea.attributeValue("AXDocument");
  return typeof document === "string" && accepts(source, document)
    ? document
    : url;
}

// encodeURIComponent leaves !'()* alone, and ")" would end the Markdown link.
/** @param {string} text */
const encode = (text) =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * @param {string} url
 * @param {Source} source
 */
function describe(url, source) {
  let link = url;
  let label = source.label ?? "Open page";
  for (const rule of Capture2Todoist.rewrites) {
    rule.match.lastIndex = 0;
    const match = rule.match.exec(url);
    if (!match) continue;
    link = rule.url(match);
    label = rule.label ?? label;
    break;
  }
  // A bare ")" would end the Markdown link.
  return `[${label}](${link.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
}

/**
 * @param {{ webArea: HSAXElement, url: string }} page
 * @param {Source} source
 */
function openQuickAdd({ webArea, url }, source) {
  // Fastmail and Chromium put the title in AXTitle, Safari and Firefox in AXDescription.
  const title =
    webArea.attributeValue("AXTitle") ||
    webArea.attributeValue("AXDescription") ||
    url;
  hs.urlevent.openURL(
    `todoist://openquickadd?content=${encode(String(title))}&description=${encode(describe(url, source))}`,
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
    const missing = source.missing ?? "No web page open";
    if (found) warn(missing);
    hs.ui.alert(missing).show();
    return;
  }
  openQuickAdd(page, source);
}

/**
 * Turns what's open in the frontmost app into a Todoist task: the message open
 * in the Fastmail app, or the page open in a browser. It opens Todoist's quick
 * add with the title as the task and a link back as its description. Nothing is
 * saved until you confirm it in Todoist. Hammerspoon needs Accessibility
 * permission.
 * @namespace Capture2Todoist
 */
const Capture2Todoist = {
  /**
   * The apps to capture from, by bundle ID. Add or delete entries.
   * @type {Partial<Record<string, Source>>}
   */
  sources: Object.fromEntries(
    Object.entries(apps.sources).map(([id, source]) => [id, toSource(source)]),
  ),

  /**
   * Links to use in place of a page's URL, whatever the app. The first rule
   * that matches wins.
   * @type {Rewrite[]}
   */
  rewrites: apps.rewrites.map(toRewrite),

  /** The bundle IDs of the apps in `sources`, to register a hotkey for. */
  get bundleIDs() {
    return Object.keys(Capture2Todoist.sources);
  },

  /** Opens Todoist's quick add, pre-filled from the frontmost app. */
  capture() {
    retry?.stop();
    const app = hs.application.frontmost();
    const source = app?.bundleID
      ? Capture2Todoist.sources[app.bundleID]
      : undefined;
    if (app && source) captureFrom(app, source, source.lazy ?? false);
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
