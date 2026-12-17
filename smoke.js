// With a message open in Fastmail or a page open in a browser, run in the Hammerspoon 2 console:
//   require("~/Code/hugoh/Fastmail2Todoist.spoon2/smoke.js")
// You have 3 seconds to switch to it. Todoist's quick add should open, pre-filled.
// Nothing is saved unless you confirm.
const spoon = hs.spoons.load("Capture2Todoist", { path: __dirname });
hs.timer.doAfter(3, () => spoon.capture());
