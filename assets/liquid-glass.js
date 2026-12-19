/*
 * CV STUDIO 3.0.0
 * Liquid Glass Optical Feedback
 */

(() => {
    "use strict";

    const SELECTOR = [
        ".hero-actions .button",
        ".contact-links .contact-link",
        ".topbar .print-button"
    ].join(",");

    const pointerQuery = window.matchMedia(
        "(hover: hover) and (pointer: fine)"
    );

    const motionQuery = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    const transparencyQuery = window.matchMedia(
        "(prefers-reduced-transparency: reduce)"
    );

    const contrastQuery = window.matchMedia(
        "(prefers-contrast: more)"
    );

    const forcedColorsQuery = window.matchMedia(
        "(forced-colors: active)"
    );

    const controls = new Set();

    let frame = 0;
    let target = null;

    let clientX = 0;
    let clientY = 0;

    const enabled = () => {
        return (
            pointerQuery.matches &&
            !motionQuery.matches &&
            !transparencyQuery.matches &&
            !contrastQuery.matches &&
            !forcedColorsQuery.matches
        );
    };

    const reset = (element) => {
        if (!element) {
            return;
        }

        element.classList.remove(
            "lg-light-active"
        );

        element.style.removeProperty(
            "--lg-light-x"
        );

        element.style.removeProperty(
            "--lg-light-y"
        );
    };

    const clear = () => {
        if (frame) {
            window.cancelAnimationFrame(frame);
            frame = 0;
        }

        if (target) {
            reset(target);
        }

        target = null;
    };

    const draw = () => {
        frame = 0;

        if (
            !target ||
            !target.isConnected ||
            !enabled()
        ) {
            clear();
            return;
        }

        const rectangle =
            target.getBoundingClientRect();

        if (
            rectangle.width < 1 ||
            rectangle.height < 1
        ) {
            clear();
            return;
        }

        const x = Math.max(
            0,
            Math.min(
                100,
                (
                    (clientX - rectangle.left)
                    / rectangle.width
                ) * 100
            )
        );

        const y = Math.max(
            0,
            Math.min(
                100,
                (
                    (clientY - rectangle.top)
                    / rectangle.height
                ) * 100
            )
        );

        target.style.setProperty(
            "--lg-light-x",
            x.toFixed(1) + "%"
        );

        target.style.setProperty(
            "--lg-light-y",
            y.toFixed(1) + "%"
        );

        target.classList.add(
            "lg-light-active"
        );
    };

    const schedule = (event) => {
        if (
            !enabled() ||
            event.pointerType === "touch"
        ) {
            return;
        }

        if (target !== event.currentTarget) {
            clear();
            target = event.currentTarget;
        }

        clientX = event.clientX;
        clientY = event.clientY;

        if (!frame) {
            frame = window.requestAnimationFrame(
                draw
            );
        }
    };

    const leave = (event) => {
        if (
            target === event.currentTarget
        ) {
            clear();
        }
    };

    const install = (element) => {
        if (controls.has(element)) {
            return;
        }

        controls.add(element);

        element.classList.add(
            "lg-optical"
        );

        element.addEventListener(
            "pointerenter",
            schedule,
            {
                passive: true
            }
        );

        element.addEventListener(
            "pointermove",
            schedule,
            {
                passive: true
            }
        );

        element.addEventListener(
            "pointerleave",
            leave,
            {
                passive: true
            }
        );

        element.addEventListener(
            "pointercancel",
            leave,
            {
                passive: true
            }
        );
    };

    const uninstall = (element) => {
        reset(element);

        element.classList.remove(
            "lg-optical"
        );

        element.removeEventListener(
            "pointerenter",
            schedule
        );

        element.removeEventListener(
            "pointermove",
            schedule
        );

        element.removeEventListener(
            "pointerleave",
            leave
        );

        element.removeEventListener(
            "pointercancel",
            leave
        );

        controls.delete(element);
    };

    const synchronize = () => {
        clear();

        if (enabled()) {
            document
                .querySelectorAll(SELECTOR)
                .forEach(install);

            return;
        }

        Array.from(controls).forEach(
            uninstall
        );
    };

    const init = () => {
        if (
            document.documentElement
                .dataset.liquidGlass === "3.0.0"
        ) {
            return;
        }

        document.documentElement
            .dataset.liquidGlass = "3.0.0";

        synchronize();

        [
            pointerQuery,
            motionQuery,
            transparencyQuery,
            contrastQuery,
            forcedColorsQuery
        ].forEach((query) => {

            if (
                typeof query.addEventListener
                === "function"
            ) {
                query.addEventListener(
                    "change",
                    synchronize
                );
            } else if (
                typeof query.addListener
                === "function"
            ) {
                query.addListener(
                    synchronize
                );
            }
        });

        window.addEventListener(
            "blur",
            clear
        );

        window.addEventListener(
            "pagehide",
            clear
        );

        document.addEventListener(
            "visibilitychange",
            () => {
                if (document.hidden) {
                    clear();
                }
            }
        );
    };

    if (
        document.readyState === "loading"
    ) {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            {
                once: true
            }
        );
    } else {
        init();
    }
})();
