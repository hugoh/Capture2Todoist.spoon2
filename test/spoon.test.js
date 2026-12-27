const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { createHs, loadSpoon } = require("hs2-mock");

const BUNDLE_ID = "com.fastmail.mac.Fastmail";
const MESSAGE_URL =
  "https://app.fastmail.com/mail/Inbox/AZkD-uu_I7gB.StlHYPecoMJJ?u=abc123";
const LINK_PREFIX = "%2Fmail%2Fsearch%3Aafter%253A1970-01-01%2F";

function front(ctl, bundleID, root) {
  const app = ctl.addApp({ bundleID, focusedWindow: ctl.window(root) });
  ctl.activate(bundleID);
  return app;
}

function setup(
  t,
  {
    url = MESSAGE_URL,
    title = "Hello",
    running = true,
    exposed = true,
    asString = false,
  } = {},
) {
  t.mock.method(console, "warn", () => {});
  const { hs, ctl } = createHs();
  const spoon = loadSpoon(path.join(__dirname, ".."), hs);
  t.after(() => spoon.stop());
  const attributes = { AXURL: asString ? url : ctl.url(url), AXTitle: title };
  const webArea = ctl.element({ role: "AXWebArea", attributes });
  const group = { children: [] };
  const root = ctl.element({
    role: "AXWindow",
    children: [ctl.element({ role: "AXGroup", children: group.children })],
  });
  const expose = () => group.children.push(webArea);
  if (exposed) expose();
  const app = running ? front(ctl, BUNDLE_ID, root) : null;
  return { hs, ctl, spoon, app, expose };
}

test("opens Todoist quick add with the subject and a link to the message", (t) => {
  const { ctl, spoon } = setup(t);
  assert.equal(spoon.capture(), spoon);
  assert.deepEqual(ctl.openedURLs, [
    "todoist://openquickadd?content=Hello&description=" +
      "%5BOpen%20in%20Fastmail%5D%28https%3A%2F%2Fapp.fastmail.com" +
      `${LINK_PREFIX}AZkD-uu_I7gB.StlHYPecoMJJ%3Fu%3Dabc123%29`,
  ]);
});

test("also reads a URL that hs.ax returns as a string", (t) => {
  const { ctl, spoon } = setup(t, { asString: true });
  spoon.capture();
  assert.equal(ctl.openedURLs.length, 1);
});

test("encodes characters that would break the query string", (t) => {
  const { ctl, spoon } = setup(t, { title: "Q&A = 100% #1+é (x)!*'" });
  spoon.capture();
  assert.ok(
    ctl.openedURLs[0].includes(
      "content=Q%26A%20%3D%20100%25%20%231%2B%C3%A9%20%28x%29%21%2A%27&description=",
    ),
  );
});

test("replaces a search with the folder-independent one", (t) => {
  const { ctl, spoon } = setup(t, {
    url: "https://app.fastmail.com/mail/search:foo.com/Tabc.Mdef?u=1",
  });
  spoon.capture();
  assert.ok(ctl.openedURLs[0].includes(`${LINK_PREFIX}Tabc.Mdef%3Fu%3D1%29`));
});

for (const url of [
  "https://app.fastmail.com/mail/Inbox/?u=abc123",
  "https://app.fastmail.com/mail/search:foo.com?u=abc123",
  "https://app.fastmail.com/calendar/month",
  "https://example.com/mail/Inbox/Tabc.Mdef",
  "[object NSURL]",
]) {
  test(`alerts when no message is open: ${url}`, (t) => {
    const { ctl, spoon } = setup(t, { url });
    spoon.capture();
    assert.deepEqual(ctl.openedURLs, []);
    assert.deepEqual(ctl.alerts, ["No Fastmail message open"]);
  });
}

test("finds the page without walking a deep unrelated subtree first", (t) => {
  const { ctl, spoon } = setup(t, { running: false });
  let walks = 0;
  const counted = (items) =>
    new Proxy(items, {
      get(target, key, receiver) {
        if (key === Symbol.iterator) walks++;
        return Reflect.get(target, key, receiver);
      },
    });
  let chain = ctl.element({ role: "AXGroup" });
  for (let i = 0; i < 20; i++) {
    chain = ctl.element({ role: "AXGroup", children: counted([chain]) });
  }
  const webArea = ctl.element({
    role: "AXWebArea",
    attributes: { AXURL: ctl.url(MESSAGE_URL), AXTitle: "Hello" },
  });
  const page = ctl.element({ role: "AXGroup", children: [webArea] });
  const root = ctl.element({ role: "AXWindow", children: [chain, page] });
  front(ctl, BUNDLE_ID, root);
  spoon.capture();
  assert.equal(ctl.openedURLs.length, 1);
  assert.ok(walks <= 3, `walked ${walks} levels of the unrelated subtree`);
});

test("falls back to AXDocument when AXURL cannot be read as a URL", (t) => {
  const { ctl, spoon } = setup(t, { running: false });
  const webArea = ctl.element({
    role: "AXWebArea",
    attributes: {
      AXURL: ctl.url("not a message"),
      AXDocument: MESSAGE_URL,
      AXTitle: "Hello",
    },
  });
  const root = ctl.element({ role: "AXWindow", children: [webArea] });
  front(ctl, BUNDLE_ID, root);
  spoon.capture();
  assert.equal(ctl.openedURLs.length, 1);
  assert.ok(ctl.openedURLs[0].includes("AZkD-uu_I7gB.StlHYPecoMJJ"));
});

test("alerts when no app is frontmost", (t) => {
  const { ctl, spoon } = setup(t, { running: false });
  spoon.capture();
  assert.deepEqual(ctl.openedURLs, []);
  assert.deepEqual(ctl.alerts, ["Nothing to capture in this app"]);
});

test("alerts in an unsupported app, even with Fastmail running", (t) => {
  const { ctl, spoon } = setup(t);
  ctl.activate("com.apple.Terminal");
  spoon.capture();
  assert.deepEqual(ctl.openedURLs, []);
  assert.deepEqual(ctl.alerts, ["Nothing to capture in this app"]);
});

const SAFARI = "com.apple.Safari";

function safari(t, pages) {
  const env = setup(t, { running: false });
  const { ctl } = env;
  const children = pages.map(({ url, title = "A page" }) =>
    ctl.element({
      role: "AXWebArea",
      attributes: { AXURL: ctl.url(url), AXTitle: "", AXDescription: title },
    }),
  );
  const app = front(ctl, SAFARI, ctl.element({ role: "AXWindow", children }));
  return { ...env, app };
}

function captured(ctl) {
  assert.equal(ctl.openedURLs.length, 1);
  const match =
    /^todoist:\/\/openquickadd\?content=([^&]*)&description=([^&]*)$/.exec(
      ctl.openedURLs[0],
    );
  assert.ok(match, ctl.openedURLs[0]);
  return match.slice(1).map(decodeURIComponent);
}

test("Safari: captures the page title from AXDescription, and its URL", (t) => {
  const { ctl, spoon } = safari(t, [
    { url: "https://example.com/a?b=1#c", title: "Example" },
  ]);
  spoon.capture();
  assert.deepEqual(captured(ctl), [
    "Example",
    "[Open page](https://example.com/a?b=1#c)",
  ]);
});

test("Safari: uses the URL as the task when the page has no title", (t) => {
  const { ctl, spoon } = safari(t, [{ url: "http://example.com/", title: "" }]);
  spoon.capture();
  assert.equal(captured(ctl)[0], "http://example.com/");
});

test("Safari: parentheses in the URL don't end the Markdown link", (t) => {
  const { ctl, spoon } = safari(t, [
    { url: "https://en.wikipedia.org/wiki/Mercury_(planet)" },
  ]);
  spoon.capture();
  assert.equal(
    captured(ctl)[1],
    "[Open page](https://en.wikipedia.org/wiki/Mercury_%28planet%29)",
  );
});

test("Safari: the URL is captured as is, tracking parameters included", (t) => {
  const url = "https://example.com/?utm_source=x&id=7&fbclid=abc";
  const { ctl, spoon } = safari(t, [{ url }]);
  spoon.capture();
  assert.equal(captured(ctl)[1], `[Open page](${url})`);
});

test("Safari: a Fastmail message gets the folder-independent link", (t) => {
  const { ctl, spoon } = safari(t, [{ url: MESSAGE_URL }]);
  spoon.capture();
  assert.equal(
    captured(ctl)[1],
    "[Open in Fastmail](https://app.fastmail.com/mail/search:after%3A1970-01-01/AZkD-uu_I7gB.StlHYPecoMJJ?u=abc123)",
  );
});

test("Safari: skips web areas that are not web pages", (t) => {
  const { ctl, spoon } = safari(t, [
    { url: "inspector-resource:///Main.html" },
    { url: "https://example.com/" },
  ]);
  spoon.capture();
  assert.equal(captured(ctl)[1], "[Open page](https://example.com/)");
});

for (const url of ["about:blank", "file:///tmp/x.html", "[object NSURL]"]) {
  test(`Safari: alerts when no web page is open: ${url}`, (t) => {
    const { ctl, spoon } = safari(t, [{ url }]);
    spoon.capture();
    assert.deepEqual(ctl.openedURLs, []);
    assert.deepEqual(ctl.alerts, ["No web page open"]);
  });
}

test("Safari: alerts at once, without the Electron retry", (t) => {
  const { ctl, spoon, app } = safari(t, []);
  spoon.capture();
  assert.deepEqual(ctl.alerts, ["No web page open"]);
  assert.ok(!app.axElement().attributeValue("AXManualAccessibility"));
});

test("turns on Electron accessibility and retries when the page is not exposed yet", async (t) => {
  const { ctl, spoon, app, expose } = setup(t, { exposed: false });
  spoon.capture();
  assert.equal(app.axElement().attributeValue("AXManualAccessibility"), true);
  assert.deepEqual(ctl.alerts, []);
  expose();
  await ctl.advance(1);
  assert.equal(ctl.openedURLs.length, 1);
});

test("gives up with an alert when the page never appears", async (t) => {
  const { ctl, spoon } = setup(t, { exposed: false });
  spoon.capture();
  await ctl.advance(10);
  assert.deepEqual(ctl.openedURLs, []);
  assert.deepEqual(ctl.alerts, ["No Fastmail message open"]);
});

test("stop() cancels a pending retry", async (t) => {
  const { ctl, spoon, expose } = setup(t, { exposed: false });
  spoon.capture();
  assert.equal(spoon.stop(), spoon);
  expose();
  await ctl.advance(10);
  assert.deepEqual([ctl.openedURLs, ctl.alerts], [[], []]);
});

test("a second capture replaces the pending retry", async (t) => {
  const { ctl, spoon, expose } = setup(t, { exposed: false });
  spoon.capture();
  spoon.capture();
  expose();
  await ctl.advance(10);
  assert.equal(ctl.openedURLs.length, 1);
});

test("capture can be bound to a hotkey, which stop() leaves alone", (t) => {
  const { ctl, spoon } = setup(t);
  spoon.bindHotkeys({ capture: [["cmd"], "t"] });
  spoon.stop();
  ctl.hotkeys[0].onPressed();
  assert.equal(ctl.openedURLs.length, 1);
});

for (const [name, bundleID, titleAttribute] of [
  ["Firefox", "org.mozilla.firefox", "AXDescription"],
  ["Chrome", "com.google.Chrome", "AXTitle"],
]) {
  const page = (ctl) =>
    ctl.element({
      role: "AXWebArea",
      attributes: {
        AXURL: ctl.url("https://example.com/"),
        AXTitle: "",
        AXDescription: "",
        [titleAttribute]: "Example",
      },
    });

  test(`${name}: captures the page title from ${titleAttribute}, and its URL`, (t) => {
    const { ctl, spoon } = setup(t, { running: false });
    front(
      ctl,
      bundleID,
      ctl.element({ role: "AXWindow", children: [page(ctl)] }),
    );
    spoon.capture();
    assert.deepEqual(captured(ctl), [
      "Example",
      "[Open page](https://example.com/)",
    ]);
  });

  test(`${name}: asks for the page and retries when it is not exposed yet`, async (t) => {
    const { ctl, spoon } = setup(t, { running: false });
    const children = [];
    const app = front(
      ctl,
      bundleID,
      ctl.element({ role: "AXWindow", children }),
    );
    spoon.capture();
    assert.equal(app.axElement().attributeValue("AXManualAccessibility"), true);
    children.push(page(ctl));
    await ctl.advance(1);
    assert.equal(captured(ctl)[0], "Example");
  });
}

function open(t, bundleID, url, configure = () => {}) {
  const env = setup(t, { running: false });
  const { ctl, spoon } = env;
  configure(spoon);
  const webArea = ctl.element({
    role: "AXWebArea",
    attributes: { AXURL: ctl.url(url), AXTitle: "Example" },
  });
  front(ctl, bundleID, ctl.element({ role: "AXWindow", children: [webArea] }));
  spoon.capture();
  return env;
}

for (const bundleID of [
  "com.brave.Browser",
  "com.microsoft.edgemac",
  "com.vivaldi.Vivaldi",
  "com.operasoftware.Opera",
  "app.zen-browser.zen",
  "com.kagi.kagimacOS",
]) {
  test(`built-in browser: ${bundleID}`, (t) => {
    const { ctl } = open(t, bundleID, "https://example.com/");
    assert.equal(captured(ctl)[1], "[Open page](https://example.com/)");
  });
}

test("sources: an added app captures any web page by default", (t) => {
  const { ctl } = open(t, "com.example.App", "https://example.com/", (s) => {
    s.sources["com.example.App"] = {};
  });
  assert.equal(captured(ctl)[1], "[Open page](https://example.com/)");
});

test("sources: match and label", (t) => {
  const { ctl } = open(t, "com.example.App", "https://tickets.test/7", (s) => {
    s.sources["com.example.App"] = {
      match: /^https:\/\/tickets\.test\//,
      label: "Open ticket",
    };
  });
  assert.equal(captured(ctl)[1], "[Open ticket](https://tickets.test/7)");
});

test("sources: a page that doesn't match is refused, with the source's message", (t) => {
  const { ctl } = open(t, "com.example.App", "https://other.test/", (s) => {
    s.sources["com.example.App"] = {
      match: /^https:\/\/tickets\.test\//,
      missing: "No ticket open",
    };
  });
  assert.deepEqual(ctl.openedURLs, []);
  assert.deepEqual(ctl.alerts, ["No ticket open"]);
});

test("sources: a global regexp matches every time", (t) => {
  const { ctl, spoon } = open(t, "com.example.App", "https://e.test/", (s) => {
    s.sources["com.example.App"] = { match: /e\.test/g };
  });
  spoon.capture();
  assert.equal(ctl.openedURLs.length, 2);
});

test("sources: only a lazy source asks for the page and retries", (t) => {
  const { ctl, spoon } = setup(t, { running: false });
  spoon.sources["com.example.App"] = { lazy: true };
  const root = () => ctl.element({ role: "AXWindow" });
  const app = front(ctl, "com.example.App", root());
  spoon.capture();
  assert.equal(app.axElement().attributeValue("AXManualAccessibility"), true);
  assert.deepEqual(ctl.alerts, []);
});

test("bundleIDs lists the sources, including added and removed ones", (t) => {
  const { spoon } = setup(t, { running: false });
  spoon.sources["com.example.App"] = {};
  delete spoon.sources["com.google.Chrome"];
  assert.ok(spoon.bundleIDs.includes("com.example.App"));
  assert.ok(spoon.bundleIDs.includes("com.apple.Safari"));
  assert.ok(!spoon.bundleIDs.includes("com.google.Chrome"));
});

const amazon = {
  match: /^https:\/\/www\.amazon\.com\/.*\/dp\/(\w+)/,
  url: (m) => `https://www.amazon.com/dp/${m[1]}`,
};

for (const bundleID of ["com.apple.Safari", "com.brave.Browser"]) {
  test(`rewrites: apply by URL, whatever the app: ${bundleID}`, (t) => {
    const url = "https://www.amazon.com/Some-Thing/dp/B000123/ref=sr_1?x=1";
    const { ctl } = open(t, bundleID, url, (s) => s.rewrites.push(amazon));
    assert.equal(
      captured(ctl)[1],
      "[Open page](https://www.amazon.com/dp/B000123)",
    );
  });
}

test("rewrites: a rule's label wins over the source's", (t) => {
  const { ctl } = open(t, "com.example.App", "https://a.test/1", (s) => {
    s.sources["com.example.App"] = { label: "Open app" };
    s.rewrites.push({
      match: /a\.test\/(\d)/,
      url: (m) => `https://b.test/${m[1]}`,
      label: "Open B",
    });
  });
  assert.equal(captured(ctl)[1], "[Open B](https://b.test/1)");
});

test("rewrites: the first matching rule wins", (t) => {
  const { ctl } = open(t, "com.apple.Safari", "https://a.test/", (s) => {
    s.rewrites.push(
      { match: /a\.test/, url: () => "https://first.test/" },
      { match: /a\.test/, url: () => "https://second.test/" },
    );
  });
  assert.equal(captured(ctl)[1], "[Open page](https://first.test/)");
});

test("rewrites: the Fastmail permalink is a built-in rule, and can be removed", (t) => {
  const { ctl } = open(t, "com.apple.Safari", MESSAGE_URL, (s) => {
    s.rewrites.length = 0;
  });
  assert.equal(captured(ctl)[1], `[Open page](${MESSAGE_URL})`);
});

test("apps.json: the built-in apps and rewrites are declared as data", (t) => {
  const apps = require("../lib/apps.json");
  const { spoon } = setup(t, { running: false });
  assert.deepEqual(Object.keys(spoon.sources), Object.keys(apps.sources));
  assert.equal(spoon.rewrites.length, apps.rewrites.length);
  assert.ok(spoon.sources[BUNDLE_ID].match instanceof RegExp);
  assert.equal(spoon.sources[BUNDLE_ID].lazy, true);
  assert.equal(typeof spoon.rewrites[0].url, "function");
});

test("apps.json: every pattern compiles, and a rewrite is a url template", () => {
  const apps = require("../lib/apps.json");
  for (const source of Object.values(apps.sources)) {
    if (source.match) new RegExp(source.match);
  }
  for (const rule of apps.rewrites) {
    new RegExp(rule.match);
    assert.equal(typeof rule.url, "string");
  }
});

const OBSIDIAN = "md.obsidian";

function titled(t, bundleID, title, configure = () => {}) {
  const env = setup(t, { running: false });
  const { ctl, spoon } = env;
  configure(spoon);
  const attributes = { AXTitle: title };
  const root = ctl.element({ role: "AXWindow", attributes });
  const app = front(ctl, bundleID, root);
  spoon.capture();
  return { ...env, app };
}

for (const [title, note, link] of [
  ["My Note - Work - Obsidian 1.16.2", "My Note", "vault=Work&file=My%20Note"],
  ["A - B - Work - Obsidian 1.16.2", "A - B", "vault=Work&file=A%20-%20B"],
  [
    "Q&A (x) #1 $2 - My Vault - Obsidian v1.5.3",
    "Q&A (x) #1 $2",
    "vault=My%20Vault&file=Q%26A%20%28x%29%20%231%20%242",
  ],
]) {
  test(`Obsidian: links to the note by vault and name: ${title}`, (t) => {
    const { ctl } = titled(t, OBSIDIAN, title);
    assert.deepEqual(captured(ctl), [
      note,
      `[Open in Obsidian](obsidian://open?${link})`,
    ]);
  });
}

for (const title of ["Obsidian", "Work - Obsidian 1.16.2", ""]) {
  test(`Obsidian: alerts at once when no note is open: "${title}"`, (t) => {
    const { ctl, app } = titled(t, OBSIDIAN, title);
    assert.deepEqual(ctl.openedURLs, []);
    assert.deepEqual(ctl.alerts, ["No Obsidian note open"]);
    assert.ok(!app.axElement().attributeValue("AXManualAccessibility"));
  });
}

test("Obsidian: alerts when the app has no window", (t) => {
  const { ctl, spoon } = setup(t, { running: false });
  ctl.addApp({ bundleID: OBSIDIAN, focusedWindow: null, mainWindow: null });
  ctl.activate(OBSIDIAN);
  spoon.capture();
  assert.deepEqual(ctl.alerts, ["No Obsidian note open"]);
});

test("sources: an added app can be captured from its window title", (t) => {
  const { ctl, spoon } = titled(t, "com.example.App", "Doc 7 | App", (s) => {
    s.sources["com.example.App"] = {
      window: {
        match: /^(Doc (\d+)) \| App$/g,
        url: (m) => `example://doc/${m[2]}`,
      },
      label: "Open doc",
    };
  });
  assert.deepEqual(captured(ctl), ["Doc 7", "[Open doc](example://doc/7)"]);
  spoon.capture();
  assert.equal(ctl.openedURLs.length, 2);
});
