/*
 * CV Studio 2.3.0
 * Executive Portrait
 */

(() => {
    "use strict";

    const VERSION = "2.3.0";

    const PORTRAIT_URL = new URL(
        "./assets/portrait.webp",
        document.baseURI
    );

    const READY_CLASS = "cv-executive-ready";

    const create = (tag, className) => {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        return element;
    };

    const isPortraitSource = (source) => {
        if (!source) {
            return false;
        }

        try {
            const url = new URL(
                source,
                document.baseURI
            );

            return (
                url.origin === PORTRAIT_URL.origin &&
                url.pathname === PORTRAIT_URL.pathname
            );
        } catch {
            return false;
        }
    };

    const initialize = () => {
        const hero = document.querySelector(
            "main .hero"
        );

        if (!hero) {
            return;
        }

        if (
            hero.dataset.executiveVersion === VERSION ||
            hero.querySelector(".cv-executive-portrait")
        ) {
            return;
        }

        const content = hero.querySelector(
            ".hero-content"
        );

        const metrics = hero.querySelector(
            ".metrics"
        );

        if (!content || !metrics) {
            return;
        }

        if (
            content.parentElement !== hero ||
            metrics.parentElement !== hero
        ) {
            console.warn(
                "[CV Studio] Unexpected Hero structure."
            );

            return;
        }

        hero.dataset.executiveVersion = VERSION;

        const layer = create(
            "div",
            "cv-executive-portrait"
        );

        layer.setAttribute(
            "aria-hidden",
            "true"
        );

        const image = new Image();

        image.className = "cv-executive-image";

        image.alt = "";

        image.decoding = "async";

        image.loading = "eager";

        image.draggable = false;

        image.setAttribute(
            "fetchpriority",
            "high"
        );

        image.setAttribute(
            "aria-hidden",
            "true"
        );

        const tone = create(
            "div",
            "cv-executive-tone"
        );

        const light = create(
            "div",
            "cv-executive-light"
        );

        tone.setAttribute(
            "aria-hidden",
            "true"
        );

        light.setAttribute(
            "aria-hidden",
            "true"
        );

        layer.append(
            image,
            tone,
            light
        );

        let activated = false;
        let selectedSource = "";

        const legacySelector = [
            ".cv-portrait",
            ".cv-portrait-wrap",
            ".cv-portrait-frame",
            ".cv-portrait-container",
            ".cv-portrait-shell",
            ".hero-portrait",
            ".hero-photo"
        ].join(",");

        const findLegacyPortrait = () => {
            const images = Array.from(
                hero.querySelectorAll("img")
            );

            return images.find((item) => {
                if (
                    item === image ||
                    layer.contains(item)
                ) {
                    return false;
                }

                return (
                    isPortraitSource(item.currentSrc) ||
                    isPortraitSource(
                        item.getAttribute("src")
                    )
                );
            }) || null;
        };

        const markLegacyPortrait = () => {
            const legacy = findLegacyPortrait();

            if (!legacy) {
                return;
            }

            const parent =
                legacy.closest(legacySelector);

            const target =
                parent &&
                parent !== hero &&
                parent !== content &&
                parent !== metrics &&
                !parent.contains(content) &&
                !parent.contains(metrics)
                    ? parent
                    : legacy;

            if (
                !target.hasAttribute(
                    "data-cve-legacy-portrait"
                )
            ) {
                target.setAttribute(
                    "data-cve-legacy-portrait",
                    ""
                );
            }
        };

        const activate = () => {
            if (
                image.naturalWidth < 1 ||
                image.naturalHeight < 1
            ) {
                return;
            }

            if (!layer.isConnected) {
                hero.insertBefore(
                    layer,
                    content
                );
            }

            markLegacyPortrait();

            hero.classList.add(
                READY_CLASS
            );

            activated = true;
        };

        const load = (source) => {
            if (
                !source ||
                !isPortraitSource(source) ||
                source === selectedSource
            ) {
                return;
            }

            selectedSource = source;

            image.src = source;
        };

        image.addEventListener(
            "load",
            async () => {
                const source = image.src;

                if (
                    typeof image.decode === "function"
                ) {
                    try {
                        await image.decode();
                    } catch {
                        /* Browser can still render a loaded image. */
                    }
                }

                if (source !== image.src) {
                    return;
                }

                activate();
            }
        );

        image.addEventListener(
            "error",
            () => {
                if (!activated) {
                    hero.classList.remove(
                        READY_CLASS
                    );

                    layer.remove();
                }
            }
        );

        const synchronize = () => {
            const legacy = findLegacyPortrait();

            if (legacy) {
                const source =
                    legacy.currentSrc ||
                    legacy.getAttribute("src");

                if (
                    source &&
                    isPortraitSource(source)
                ) {
                    const url = new URL(
                        source,
                        document.baseURI
                    );

                    if (
                        !selectedSource ||
                        (
                            url.search &&
                            url.href !== selectedSource
                        )
                    ) {
                        load(url.href);
                    }
                }
            }

            if (activated) {
                markLegacyPortrait();
            }
        };

        const legacy = findLegacyPortrait();

        if (legacy) {
            const source =
                legacy.currentSrc ||
                legacy.getAttribute("src");

            if (
                source &&
                isPortraitSource(source)
            ) {
                load(
                    new URL(
                        source,
                        document.baseURI
                    ).href
                );
            }
        }

        if (!selectedSource) {
            load(PORTRAIT_URL.href);
        }

        if ("MutationObserver" in window) {
            const observer =
                new MutationObserver(
                    synchronize
                );

            observer.observe(
                hero,
                {
                    childList: true,
                    subtree: true
                }
            );

            window.setTimeout(
                () => {
                    observer.disconnect();
                    synchronize();
                },
                8000
            );
        }

        window.addEventListener(
            "pageshow",
            synchronize,
            {
                passive: true
            }
        );
    };

    if (
        document.readyState === "loading"
    ) {
        document.addEventListener(
            "DOMContentLoaded",
            initialize,
            {
                once: true
            }
        );
    } else {
        initialize();
    }
})();
