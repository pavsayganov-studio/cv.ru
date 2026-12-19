/*! CV Studio 3.2.0 | Liquid Glass Navbar */
(() => {
"use strict";
const initialize = () => {
const bar = document.querySelector(".shell .topbar");
if (!bar || bar.hasAttribute("data-ng-ready")) {
return;
}
bar.setAttribute("data-ng-ready", "true");
const reducedMotion = window.matchMedia(
"(prefers-reduced-motion: reduce)"
);
const reducedTransparency = window.matchMedia(
"(prefers-reduced-transparency: reduce)"
);
const highContrast = window.matchMedia(
"(prefers-contrast: more)"
);
const forcedColors = window.matchMedia(
"(forced-colors: active)"
);
const finePointer = window.matchMedia(
"(hover: hover) and (pointer: fine)"
);
if (window.getComputedStyle(bar).position === "static") {
bar.style.position = "relative";
}
const optics = document.createElement("span");
optics.className = "ng-optics";
optics.setAttribute("aria-hidden", "true");
const reflection = document.createElement("span");
reflection.className = "ng-reflection";
const wave = document.createElement("span");
wave.className = "ng-wave";
optics.append(reflection, wave);
bar.prepend(optics);
let frame = 0;
let rectangle = null;
let pointerX = 0;
let pointerY = 0;
let waveAnimation = null;
let pressedElement = null;
let pressedTimer = 0;
const effectsAllowed = () => {
return (
!reducedMotion.matches &&
!reducedTransparency.matches &&
!highContrast.matches &&
!forcedColors.matches &&
!document.hidden
);
};
const getRect = () => {
if (!rectangle) {
rectangle = bar.getBoundingClientRect();
}
return rectangle;
};
const invalidateGeometry = () => {
rectangle = null;
};
const clearPressed = () => {
if (pressedTimer) {
window.clearTimeout(pressedTimer);
pressedTimer = 0;
}
if (pressedElement) {
pressedElement.classList.remove("ng-pressed");
pressedElement = null;
}
};
const clearReflection = () => {
if (frame) {
window.cancelAnimationFrame(frame);
frame = 0;
}
bar.classList.remove("ng-reflecting");
invalidateGeometry();
};
const stopEffects = () => {
clearReflection();
clearPressed();
if (waveAnimation) {
waveAnimation.cancel();
waveAnimation = null;
}
};
const renderReflection = () => {
frame = 0;
if (!effectsAllowed() || !finePointer.matches) {
clearReflection();
return;
}
const rect = getRect();
const x = pointerX - rect.left;
const y = pointerY - rect.top;
reflection.style.transform =
`translate3d(${x - 150}px, ${y - 75}px, 0)`;
bar.classList.add("ng-reflecting");
};
const moveReflection = (event) => {
if (
event.pointerType === "touch" ||
!finePointer.matches ||
!effectsAllowed()
) {
return;
}
pointerX = event.clientX;
pointerY = event.clientY;
if (!frame) {
frame = window.requestAnimationFrame(
renderReflection
);
}
};
const enterReflection = (event) => {
invalidateGeometry();
moveReflection(event);
};
const playWave = (clientX, clientY) => {
if (
!effectsAllowed() ||
typeof wave.animate !== "function"
) {
return;
}
const rect = bar.getBoundingClientRect();
const x = clientX - rect.left;
const y = clientY - rect.top;
if (
x < 0 ||
y < 0 ||
x > rect.width ||
y > rect.height
) {
return;
}
const width = wave.offsetWidth;
const height = wave.offsetHeight;
if (!width || !height) {
return;
}
const tx = x - width / 2;
const ty = y - height / 2;
const translate =
`translate3d(${tx}px, ${ty}px, 0)`;
if (waveAnimation) {
waveAnimation.cancel();
}
waveAnimation = wave.animate(
[
{
opacity: 0,
transform:
`${translate} scale(.12)`,
offset: 0
},
{
opacity: .95,
transform:
`${translate} scale(.38)`,
offset: .18
},
{
opacity: .54,
transform:
`${translate} scale(.85)`,
offset: .50
},
{
opacity: 0,
transform:
`${translate} scale(1.65)`,
offset: 1
}
],
{
duration: 680,
easing:
"cubic-bezier(.18,.62,.27,1)",
fill: "none"
}
);
};
const pressControl = (control) => {
clearPressed();
if (
!control ||
!effectsAllowed() ||
!control.matches(".navigation > a")
) {
return;
}
pressedElement = control;
control.classList.add("ng-pressed");
pressedTimer = window.setTimeout(
clearPressed,
700
);
};
const onPointerDown = (event) => {
if (
!event.isPrimary ||
event.button !== 0 ||
!effectsAllowed()
) {
return;
}
if (!(event.target instanceof Element)) {
return;
}
const control = event.target.closest(
"a, button, [role='button']"
);
if (!control || !bar.contains(control)) {
return;
}
if (
control.hasAttribute("disabled") ||
control.getAttribute("aria-disabled") === "true"
) {
return;
}
playWave(
event.clientX,
event.clientY
);
pressControl(control);
};
const onKeyboard = (event) => {
if (
event.repeat ||
!effectsAllowed() ||
(event.key !== "Enter" && event.key !== " ")
) {
return;
}
if (!(event.target instanceof Element)) {
return;
}
const control = event.target.closest(
"a, button, [role='button']"
);
if (!control || !bar.contains(control)) {
return;
}
if (
event.key === " " &&
control.matches("a")
) {
return;
}
const rect = control.getBoundingClientRect();
playWave(
rect.left + rect.width / 2,
rect.top + rect.height / 2
);
pressControl(control);
};
bar.addEventListener(
"pointerenter",
enterReflection,
{ passive: true }
);
bar.addEventListener(
"pointermove",
moveReflection,
{ passive: true }
);
bar.addEventListener(
"pointerleave",
clearReflection,
{ passive: true }
);
bar.addEventListener(
"pointercancel",
clearReflection,
{ passive: true }
);
bar.addEventListener(
"pointerdown",
onPointerDown,
{ passive: true }
);
bar.addEventListener(
"keydown",
onKeyboard
);
window.addEventListener(
"resize",
invalidateGeometry,
{ passive: true }
);
window.addEventListener(
"blur",
stopEffects
);
window.addEventListener(
"pagehide",
stopEffects
);
document.addEventListener(
"visibilitychange",
() => {
if (document.hidden) {
stopEffects();
}
}
);
if ("ResizeObserver" in window) {
const resizeObserver = new ResizeObserver(
invalidateGeometry
);
resizeObserver.observe(bar);
}
const preferences = [
reducedMotion,
reducedTransparency,
highContrast,
forcedColors,
finePointer
];
for (const preference of preferences) {
if (
typeof preference.addEventListener === "function"
) {
preference.addEventListener(
"change",
stopEffects
);
}
}
};
if (document.readyState === "loading") {
document.addEventListener(
"DOMContentLoaded",
initialize,
{ once: true }
);
} else {
initialize();
}
})();
;
/*! CV Studio Mobile Dock 3.3.0 */
(() => {
"use strict";
const initialize = () => {
const bar = document.querySelector(
".shell .topbar"
);
if (!bar || bar.dataset.cgReady) {
return;
}
bar.dataset.cgReady = "true";
const mobile = window.matchMedia(
"(max-width: 850px)"
);
const findLanguageControls = () => {
const triggers = bar.querySelectorAll(
"button[aria-haspopup], " +
"button[aria-expanded], " +
".cv-language-button, " +
".cv-language-toggle, " +
".cv-lang-trigger, " +
".language-trigger, " +
".language-toggle"
);
let found = false;
for (const trigger of triggers) {
if (trigger.id === "print-resume") {
continue;
}
const container = trigger.parentElement;
if (!container) {
continue;
}
let menu = null;
const controls = trigger.getAttribute(
"aria-controls"
);
if (controls) {
const controlled =
document.getElementById(controls);
if (
controlled &&
bar.contains(controlled)
) {
menu = controlled;
}
}
if (!menu) {
menu = container.querySelector(
'[role="menu"], ' +
'[role="listbox"], ' +
'.cv-language-menu, ' +
'.cv-lang-menu, ' +
'.language-menu'
);
}
if (!menu) {
for (const child of container.children) {
if (
child === trigger ||
child.contains(trigger)
) {
continue;
}
const links = child.querySelectorAll(
'a[href*="en.html"], ' +
'a[href*="pt-BR.html"], ' +
'[hreflang]'
);
if (links.length >= 1) {
menu = child;
break;
}
}
}
if (
!menu ||
menu === bar ||
menu.contains(trigger) ||
menu.classList.contains("navigation")
) {
continue;
}
trigger.classList.add(
"cg-language-trigger"
);
menu.classList.add(
"cg-language-menu"
);
if (
container !== bar &&
!container.classList.contains("navigation")
) {
container.classList.add(
"cg-language-container"
);
}
found = true;
}
return found;
};
if (!findLanguageControls()) {
const observer = new MutationObserver(() => {
if (findLanguageControls()) {
observer.disconnect();
}
});
observer.observe(
bar,
{
childList: true,
subtree: true
}
);
window.setTimeout(() => {
observer.disconnect();
}, 5000);
}
const updateDockSize = () => {
if (!mobile.matches) {
document.documentElement.style.removeProperty(
"--cg-dock-height"
);
return;
}
const height = Math.ceil(
bar.getBoundingClientRect().height
);
if (height > 0 && height < 160) {
document.documentElement.style.setProperty(
"--cg-dock-height",
`${height}px`
);
}
};
if ("ResizeObserver" in window) {
const sizeObserver = new ResizeObserver(() => {
updateDockSize();
});
sizeObserver.observe(bar);
}
if (typeof mobile.addEventListener === "function") {
mobile.addEventListener(
"change",
updateDockSize
);
}
updateDockSize();
};
if (document.readyState === "loading") {
document.addEventListener(
"DOMContentLoaded",
initialize,
{ once: true }
);
} else {
initialize();
}
})();
