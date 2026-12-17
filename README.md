# Capture2Todoist

A [Hammerspoon 2](https://github.com/Hammerspoon/Hammerspoon2) Spoon that turns what you have open into a
Todoist task, with a link back to it:

- **Fastmail app**: the open message. The link does not depend on the message's folder, so it keeps working
  after you move it (except to Spam or Trash).
- **Safari, Firefox, Chrome, Brave, Edge, Vivaldi, Opera, Zen and Orion**: the current page, without `utm_*`, `fbclid` and `gclid` parameters. A Fastmail message open in
  a browser gets the same link as in the app.

It was called Fastmail2Todoist; the Hammerspoon 1 version is still
[Fastmail2Todoist.spoon](https://github.com/hugoh/Fastmail2Todoist.spoon).

## Requirements

Hammerspoon 2 with Accessibility permission, and the Todoist Mac app.

## Install

Download `Capture2Todoist.spoon2.zip` from the
[latest release](https://github.com/hugoh/Fastmail2Todoist.spoon2/releases/latest), unzip it, and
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

## Develop

`mise run test` type-checks and tests against [hs2-mock](https://github.com/hugoh/hs2-mock). To run the
working copy: `hs.spoons.load("Capture2Todoist", { path: "~/Code/hugoh/Fastmail2Todoist.spoon2" })`.
