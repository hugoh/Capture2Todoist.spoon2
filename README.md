# Capture2Todoist

A [Hammerspoon 2](https://github.com/Hammerspoon/Hammerspoon2) Spoon that turns what you have open into a
Todoist task, with a link back to it:

- **Fastmail app**: the open message. The link does not depend on the message's folder, so it keeps working
  after you move it (except to Spam or Trash).
- **Safari, Firefox, Chrome, Brave, Edge, Vivaldi, Opera, Zen and Orion**: the current page's URL. A Fastmail message open in
  a browser gets the same link as in the app.

It replaces [Fastmail2Todoist.spoon2](https://github.com/hugoh/Fastmail2Todoist.spoon2), which only captured
from Fastmail.

## Requirements

Hammerspoon 2 with Accessibility permission, and the Todoist Mac app.

## Install

Download `Capture2Todoist.spoon2.zip` from the
[latest release](https://github.com/hugoh/Capture2Todoist.spoon2/releases/latest), unzip it, and
double-click `Capture2Todoist.spoon2`.

## Configure

```js
hs.spoons.use("Capture2Todoist", {
  hotkeys: "default", // capture on ctrl+alt+cmd+I
});
```

To have the hotkey only in the apps it can capture from, use
[AppSpecificHotkeys](https://github.com/hugoh/AppSpecificHotkeys.spoon2):

```js
const capture = hs.spoons.load("Capture2Todoist");
const hotkeys = hs.spoons.load("AppSpecificHotkeys");
for (const id of capture.bundleIDs) {
  hotkeys.register(id, [
    { mods: ["ctrl", "alt"], key: "space", func: () => capture.capture() },
  ]);
}
hotkeys.start();
```

### Other apps

An app that shows a web page can be added by bundle ID, before registering hotkeys. All fields are optional.

```js
capture.sources["com.example.App"] = {
  match: /^https:\/\/tickets\.example\.com\//, // default: any http(s) URL
  label: "Open ticket", // default: "Open page"
  missing: "No ticket open", // default: "No web page open"
  lazy: true, // Electron and others that only expose the page once asked to
};
```

### Other links

A rewrite replaces the link for matching URLs, whatever app they are open in. The first match wins.

```js
capture.rewrites.push({
  match: /^https:\/\/www\.amazon\.com\/.*\/dp\/(\w+)/,
  url: (match) => `https://www.amazon.com/dp/${match[1]}`,
  label: "Open on Amazon", // optional
});
```

## Contributing

PRs to add support for other apps are welcome. The built-in apps and link rewrites are data in
[`lib/apps.json`](lib/apps.json): regular expressions are strings, and a rewrite's `url` is a template where `$1` is
the first group of its `match`. If the app shows a web page, it may only need its bundle ID added to `sources` there. Please say which app and version you tried it with.

## Develop

`mise run test` type-checks and tests against [hs2-mock](https://github.com/hugoh/hs2-mock). To run the
working copy: `hs.spoons.load("Capture2Todoist", { path: "~/Code/hugoh/Capture2Todoist.spoon2" })`.
