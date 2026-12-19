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
