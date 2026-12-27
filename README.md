# Capture2Todoist

A [Hammerspoon 2](https://github.com/Hammerspoon/Hammerspoon2) Spoon that turns what you have open into a
Todoist task, with a link back to it:

- **Fastmail app**: the open message. The link does not depend on the message's folder, so it keeps working
  after you move it (except to Spam or Trash).
- **Obsidian**: the open note, linked by vault and note name (see [Obsidian links](#obsidian-links)).
- **Safari, Firefox, Chrome, Brave, Edge, Vivaldi, Opera, Zen and Orion**: the current page's URL. A Fastmail message open in
  a browser gets the same link as in the app.

It replaces [Fastmail2Todoist.spoon2](https://github.com/hugoh/Fastmail2Todoist.spoon2), which only captured
from Fastmail.

## Requirements

Hammerspoon 2 with Accessibility permission, and the Todoist Mac app.

## Install

Add this to your Hammerspoon 2 config:

```js
hs.spoons.use("Capture2Todoist", {
  source:
    "https://github.com/hugoh/Capture2Todoist.spoon2/releases/latest/download/Capture2Todoist.spoon2.zip",
  hotkeys: "default", // capture on ctrl+alt+cmd+I
});
```

The first time it runs, it downloads and installs the Spoon in the background, with a notification when it is ready.
After that it loads the installed copy.

- **Update**: run `hs.spoons.update("Capture2Todoist")` in the console, then reload your config.
- **Pin a version**: use a [release](https://github.com/hugoh/Capture2Todoist.spoon2/releases)'s own zip URL as `source`, and
  its SHA-256, shown on the release page, as `sha256`.
- **Install by hand**: download `Capture2Todoist.spoon2.zip` from the
  [latest release](https://github.com/hugoh/Capture2Todoist.spoon2/releases/latest), unzip it, and double-click
  `Capture2Todoist.spoon2`. `source` is then not needed, but `hs.spoons.update()` can't update it.

Use the release zip, not `source: "hugoh/Capture2Todoist.spoon2"`: the repository is not a ready-to-run Spoon.

## Configure

To have the hotkey only in the apps it can capture from, use
[AppSpecificHotkeys](https://github.com/hugoh/AppSpecificHotkeys.spoon2), with this instead of the call above:

```js
Promise.all([
  hs.spoons.use("Capture2Todoist", {
    source:
      "https://github.com/hugoh/Capture2Todoist.spoon2/releases/latest/download/Capture2Todoist.spoon2.zip",
  }),
  hs.spoons.use("AppSpecificHotkeys", {
    source:
      "https://github.com/hugoh/AppSpecificHotkeys.spoon2/releases/latest/download/AppSpecificHotkeys.spoon2.zip",
  }),
])
  .then(([capture, hotkeys]) => {
    for (const id of capture.bundleIDs) {
      hotkeys.register(id, [
        { mods: ["ctrl", "alt"], key: "space", func: () => capture.capture() },
      ]);
    }
    hotkeys.start();
  })
  .catch((err) => console.error(err.message));
```

### Other apps

An app that shows a web page can be added by bundle ID, in Capture2Todoist's `fn: (capture) => { ... }` option. All
fields are optional.

```js
capture.sources["com.example.App"] = {
  match: /^https:\/\/tickets\.example\.com\//, // default: any http(s) URL
  label: "Open ticket", // default: "Open page"
  missing: "No ticket open", // default: "No web page open"
  lazy: true, // Electron and others that only expose the page once asked to
};
```

An app that doesn't show a web page can be captured from its window's title instead. The first group of `match` is the
task:

```js
capture.sources["com.example.Editor"] = {
  window: {
    match: /^(.+) \| Editor$/,
    url: (match) => `editor://open?name=${encodeURIComponent(match[1])}`,
  },
  label: "Open in Editor",
  missing: "No document open",
};
```

### Other links

A rewrite replaces the link for matching URLs, whatever app they are open in. The first match wins. Add it in `fn` too.

```js
capture.rewrites.push({
  match: /^https:\/\/www\.amazon\.com\/.*\/dp\/(\w+)/,
  url: (match) => `https://www.amazon.com/dp/${match[1]}`,
  label: "Open on Amazon", // optional
});
```

### Obsidian links

The link looks like `obsidian://open?vault=My%20Vault&file=My%20Note`. It works on any device with Obsidian and a vault of
the same name, if the Todoist app there opens `obsidian://` links.

- It keeps working when you move the note to another folder, but not when you rename the note or the vault.
- The note and vault come from the window's title, which has no folder. If two notes have the same name, the link may open
  the other one.
- Views that are not notes, such as Settings or the graph, have the same kind of title, so they are captured as if they
  were notes.
- A vault name that contains " - " is not read correctly.

## Contributing

PRs to add support for other apps are welcome. The built-in apps and link rewrites are data in
[`lib/apps.json`](lib/apps.json): regular expressions are strings, and a rewrite's `url` is a template where `$1` is
the first group of its `match`. A `window` `url` is one too, with the groups percent-encoded. If the app shows a web page, it may only need its bundle ID added to `sources` there. Please say which app and version you tried it with.

## Develop

`mise run test` type-checks and tests against [hs2-mock](https://github.com/hugoh/hs2-mock). To run the
working copy: `hs.spoons.load("Capture2Todoist", { path: "~/Code/hugoh/Capture2Todoist.spoon2" })`.
