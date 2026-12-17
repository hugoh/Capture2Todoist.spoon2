# Capture2Todoist

A [Hammerspoon 2](https://github.com/Hammerspoon/Hammerspoon2) Spoon that turns what you have open into a
Todoist task, with a link back to it:

- **Fastmail app**: the open message. The link does not depend on the message's folder, so it keeps working
  after you move it (except to Spam or Trash).
- **Safari, Firefox and Chrome**: the current page, without `utm_*`, `fbclid` and `gclid` parameters. A Fastmail message open in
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

## Develop

`mise run test` type-checks and tests against [hs2-mock](https://github.com/hugoh/hs2-mock). To run the
working copy: `hs.spoons.load("Capture2Todoist", { path: "~/Code/hugoh/Fastmail2Todoist.spoon2" })`.
