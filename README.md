# Fastmail2Todoist

A [Hammerspoon 2](https://github.com/Hammerspoon/Hammerspoon2) Spoon that turns the message open in the
Fastmail app into a Todoist task, with a link back to the message. The link does not depend on the message's
folder, so it keeps working after you move it (except to Spam or Trash). The Hammerspoon 1 version is
[Fastmail2Todoist.spoon](https://github.com/hugoh/Fastmail2Todoist.spoon).

## Requirements

Hammerspoon 2 with Accessibility permission, and the Fastmail and Todoist Mac apps.

## Install

Download `Fastmail2Todoist.spoon2.zip` from the
[latest release](https://github.com/hugoh/Fastmail2Todoist.spoon2/releases/latest), unzip it, and
double-click `Fastmail2Todoist.spoon2`.

## Configure

```js
hs.spoons.use("Fastmail2Todoist", {
  hotkeys: "default", // capture on ctrl+alt+cmd+I
});
```

## Develop

`mise run test` type-checks and tests against [hs2-mock](https://github.com/hugoh/hs2-mock). To run the
working copy: `hs.spoons.load("Fastmail2Todoist", { path: "~/Code/hugoh/Fastmail2Todoist.spoon2" })`.
