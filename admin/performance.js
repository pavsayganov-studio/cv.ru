/* CV Studio Performance 1.2.0 */

(() => {
    "use strict";

    if (window.__cvStudioPerformanceInstalled) {
        return;
    }

    Object.defineProperty(
        window,
        "__cvStudioPerformanceInstalled",
        {
            value: true,
            configurable: false,
            writable: false
        }
    );

    const VERSION = "1.2.0";

    const processedFrames = new WeakSet();
    const optimizedDocuments = new WeakSet();

    let editorInitialized = false;
    let initializationScheduled = false;

    const previewCSS = `
        /* CV Studio — lightweight preview */

        html,
        body {
            scroll-behavior: auto !important;
            background-attachment: scroll !important;
        }

        html {
            scroll-padding-block: 18px;
        }

        *,
        *::before,
        *::after {
            scroll-behavior: auto !important;
            animation: none !important;
            transition: none !important;
        }

        body,
        body * {
            scrollbar-width: thin;
            scrollbar-color:
                rgba(105, 131, 167, .34)
                transparent;
        }

        ::-webkit-scrollbar {
            width: 9px;
            height: 9px;
        }

        ::-webkit-scrollbar-track {
            background: transparent;
        }

        ::-webkit-scrollbar-thumb {
            border: 3px solid transparent;
            border-radius: 100px;
            background: rgba(105, 131, 167, .35);
            background-clip: padding-box;
        }

        ::-webkit-scrollbar-thumb:hover {
            background-color: rgba(78, 109, 155, .54);
        }

        .reveal,
        .reveal.visible,
        .reveal.is-visible,
        [data-reveal] {
            opacity: 1 !important;
            visibility: visible !important;
            transform: none !important;
        }

        .topbar,
        .glass,
        .glass-panel,
        .panel,
        .card,
        .metric,
        .profile-point,
        .language,
        .education-item,
        .region-item,
        .contact-link,
        .job,
        .skill-group,
        .navigation,
        .hero-status,
        .availability,
        .remote,
        .footer {
            -webkit-backdrop-filter: none !important;
            backdrop-filter: none !important;
        }

        .topbar {
            background-color:
                rgba(247, 250, 255, .97) !important;
        }

        .panel,
        .glass-panel,
        .card {
            box-shadow:
                0 5px 15px rgba(23, 49, 88, .045),
                0 1px 2px rgba(23, 49, 88, .025)
                !important;
        }

        .hero {
            box-shadow:
                0 8px 24px rgba(14, 34, 67, .13)
                !important;
        }

        .hero::before,
        .hero::after,
        .hero-orbit,
        .hero-orbits,
        .orbital,
        .orbital-art,
        .hero-decoration,
        .hero-visual,
        .hero-art,
        .decorative-orb,
        .hero svg {
            animation: none !important;
        }

        .hero-orbit,
        .hero-orbits,
        .orbital,
        .orbital-art,
        .hero-decoration,
        .hero-visual {
            pointer-events: none !important;
        }

        body::before,
        body::after {
            animation: none !important;
            -webkit-backdrop-filter: none !important;
            backdrop-filter: none !important;
        }

        [data-studio-id] {
            scroll-margin-block: 24px;
        }

        a,
        button,
        [data-studio-id] {
            -webkit-tap-highlight-color: transparent;
        }

        [data-cv-preview-glass] {
            -webkit-backdrop-filter: none !important;
            backdrop-filter: none !important;
            background-color:
                var(--cv-preview-background) !important;
        }

        @media (prefers-reduced-motion: reduce) {
            *,
            *::before,
            *::after {
                animation: none !important;
                transition: none !important;
            }
        }
    `;

    function safely(callback) {
        try {
            return callback();
        } catch {
            return undefined;
        }
    }

    function whenIdle(callback, timeout = 500) {
        if ("requestIdleCallback" in window) {
            window.requestIdleCallback(
                callback,
                { timeout }
            );
        } else {
            window.setTimeout(callback, 42);
        }
    }

    function parseColor(value) {
        if (!value) {
            return null;
        }

        const match = value.match(
            /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i
        );

        if (!match) {
            return null;
        }

        const r = Number(match[1]);
        const g = Number(match[2]);
        const b = Number(match[3]);

        const a = match[4] === undefined
            ? 1
            : Number(match[4]);

        if (![r, g, b, a].every(Number.isFinite)) {
            return null;
        }

        return {
            r,
            g,
            b,
            a,
            lightness:
                r * .2126 +
                g * .7152 +
                b * .0722
        };
    }

    function optimizedColor(color) {
        if (!color || color.a < .32) {
            return null;
        }

        const dark = color.lightness < 105;

        const opacity = dark
            ? Math.max(color.a, .96)
            : Math.max(color.a, .945);

        return {
            theme: dark ? "dark" : "light",

            value:
                "rgba(" +
                Math.round(color.r) + ", " +
                Math.round(color.g) + ", " +
                Math.round(color.b) + ", " +
                opacity +
                ")"
        };
    }

    function hasBackdrop(style) {
        const filter =
            style.backdropFilter ||
            style.webkitBackdropFilter ||
            style.getPropertyValue(
                "-webkit-backdrop-filter"
            );

        return Boolean(
            filter &&
            filter !== "none" &&
            filter !== "normal"
        );
    }

    function hasExpensiveShadow(shadow) {
        if (!shadow || shadow === "none") {
            return false;
        }

        const values = shadow.match(
            /-?[\d.]+px/g
        );

        if (!values) {
            return false;
        }

        for (let index = 2; index < values.length;) {
            const blur = parseFloat(values[index]);

            if (blur >= 28) {
                return true;
            }

            index += 4;
        }

        return false;
    }

    function isVisibleElement(element, style) {
        return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            !element.hidden
        );
    }

    function isDialogElement(element) {
        return Boolean(
            element.closest(
                "dialog," +
                '[role="dialog"],' +
                '[aria-modal="true"],' +
                ".modal," +
                ".modal-backdrop," +
                ".overlay," +
                ".toast," +
                "#cv-access"
            )
        );
    }

    function isScrollable(value) {
        return (
            value === "auto" ||
            value === "scroll" ||
            value === "overlay"
        );
    }

    function collectEditorElements() {
        const result = new Set();

        const selectors = [
            "main",
            "aside",
            "header",
            "nav",
            "section",
            "footer",

            ".app",
            ".app-shell",
            ".app-layout",
            ".workspace",
            ".workspace-main",
            ".sidebar",
            ".sidebar-inner",
            ".sidebar-content",
            ".sidebar-nav",
            ".studio",
            ".studio-shell",
            ".studio-main",
            ".studio-header",
            ".studio-sidebar",
            ".topbar",
            ".toolbar",
            ".editor",
            ".editor-panel",
            ".editor-content",
            ".editor-body",
            ".editor-scroll",
            ".editor-header",
            ".editor-fields",
            ".field-list",
            ".fields",
            ".field-group",
            ".field-card",
            ".section-card",
            ".content-panel",
            ".panel",
            ".panel-header",
            ".panel-body",
            ".panel-content",
            ".preview",
            ".preview-panel",
            ".preview-stage",
            ".preview-wrapper",
            ".preview-container",
            ".preview-inner",
            ".preview-scroll",
            ".preview-viewport",
            ".preview-canvas",
            ".preview-header",
            ".preview-toolbar",
            ".preview-frame",
            ".project-card",
            ".project",
            ".glass",
            ".glass-panel",
            ".navigation",
            ".main-content",
            ".content",
            ".layout",
            ".glass-card",
            ".card",
            "#cv-session"
        ];

        const nodes = document.querySelectorAll(
            selectors.join(",")
        );

        for (const element of nodes) {
            if (result.size >= 240) {
                break;
            }

            result.add(element);
        }

        const samples = document.querySelectorAll(
            "textarea, input, iframe"
        );

        let count = 0;

        for (const sample of samples) {
            if (count >= 18) {
                break;
            }

            let current = sample.parentElement;
            let depth = 0;

            while (
                current &&
                current !== document.body &&
                depth < 10
            ) {
                result.add(current);

                current = current.parentElement;
                depth++;
            }

            count++;
        }

        return Array.from(result);
    }

    function optimizeEditor() {
        if (
            document.documentElement.classList.contains(
                "cv-access-locked"
            )
        ) {
            return;
        }

        const elements = collectEditorElements();

        const updates = [];

        /*
         * Read computed styles first.
         * No DOM writes during the measurement phase.
         */

        for (const element of elements) {
            if (
                !element.isConnected ||
                isDialogElement(element)
            ) {
                continue;
            }

            const style = window.getComputedStyle(
                element
            );

            if (!isVisibleElement(element, style)) {
                continue;
            }

            const update = {
                element,
                glass: null,
                softShadow: false,
                scrollSurface: null,
                boundary: false
            };

            const backdrop = hasBackdrop(style);

            const scrollY = isScrollable(
                style.overflowY
            );

            const scrollX = isScrollable(
                style.overflowX
            );

            const shadow = hasExpensiveShadow(
                style.boxShadow
            );

            if (
                !backdrop &&
                !scrollY &&
                !scrollX &&
                !shadow
            ) {
                continue;
            }

            const rectangle =
                element.getBoundingClientRect();

            if (
                rectangle.width < 40 ||
                rectangle.height < 28
            ) {
                continue;
            }

            const area =
                rectangle.width *
                rectangle.height;

            if (backdrop && area >= 5000) {
                const color = parseColor(
                    style.backgroundColor
                );

                update.glass = optimizedColor(
                    color
                );
            }

            if (
                shadow &&
                area >= 25000 &&
                style.position !== "absolute" &&
                style.position !== "fixed"
            ) {
                update.softShadow = true;
            }

            if (
                scrollY &&
                rectangle.height >= 140
            ) {
                update.scrollSurface =
                    element.scrollHeight >
                    element.clientHeight + 2
                        ? "panel"
                        : "regular";

                update.boundary =
                    style.position !== "fixed" &&
                    style.position !== "sticky";

            } else if (
                scrollX &&
                !scrollY &&
                rectangle.width >= 140
            ) {
                update.scrollSurface = "horizontal";
            }

            updates.push(update);
        }

        /*
         * Apply changes together.
         * No measurement inside the write phase.
         */

        for (const update of updates) {
            const element = update.element;

            if (!element.isConnected) {
                continue;
            }

            if (update.glass) {
                element.style.setProperty(
                    "--cv-optimized-glass",
                    update.glass.value
                );

                element.setAttribute(
                    "data-cv-glass",
                    update.glass.theme
                );
            }

            if (update.softShadow) {
                element.setAttribute(
                    "data-cv-soft-shadow",
                    ""
                );
            }

            if (update.scrollSurface) {
                element.setAttribute(
                    "data-cv-scroll-surface",
                    update.scrollSurface
                );
            }

            if (update.boundary) {
                element.setAttribute(
                    "data-cv-render-boundary",
                    ""
                );
            }
        }
    }

    function optimizePreviewGlass(previewDocument) {
        const previewWindow =
            previewDocument.defaultView;

        if (!previewWindow) {
            return;
        }

        const elements =
            previewDocument.querySelectorAll(
                "header, main, section, article, aside," +
                " footer, nav, .panel, .glass, .metric," +
                " .topbar, .card, .contact-link," +
                " .education-item, .region-item"
            );

        const updates = [];

        let count = 0;

        for (const element of elements) {
            if (count >= 120) {
                break;
            }

            count++;

            const style =
                previewWindow.getComputedStyle(
                    element
                );

            if (!hasBackdrop(style)) {
                continue;
            }

            const color = parseColor(
                style.backgroundColor
            );

            const optimized = optimizedColor(
                color
            );

            if (!optimized) {
                continue;
            }

            updates.push({
                element,
                color: optimized.value
            });
        }

        for (const update of updates) {
            update.element.style.setProperty(
                "--cv-preview-background",
                update.color
            );

            update.element.setAttribute(
                "data-cv-preview-glass",
                ""
            );
        }
    }

    function pauseDecorativeSVG(previewDocument) {
        const elements =
            previewDocument.querySelectorAll(
                ".hero svg," +
                ".hero-orbit svg," +
                ".hero-orbits svg," +
                ".orbital-art svg," +
                "svg.hero-orbit," +
                "svg.orbital-art"
            );

        for (const svg of elements) {
            if (
                typeof svg.pauseAnimations !==
                "function"
            ) {
                continue;
            }

            if (
                !svg.querySelector(
                    "animate," +
                    "animateTransform," +
                    "animateMotion"
                )
            ) {
                continue;
            }

            safely(() => {
                svg.pauseAnimations();
            });
        }
    }

    function installPreviewStyles(previewDocument) {
        const existing = previewDocument.getElementById(
            "cv-studio-performance-preview"
        );

        if (existing) {
            return;
        }

        const head = previewDocument.head;

        if (!head) {
            return;
        }

        const style = previewDocument.createElement(
            "style"
        );

        style.id = "cv-studio-performance-preview";

        style.setAttribute(
            "data-version",
            VERSION
        );

        style.textContent = previewCSS;

        head.appendChild(style);
    }

    function optimizePreview(frame) {
        if (!frame || !frame.isConnected) {
            return;
        }

        if (!frame.hasAttribute("srcdoc")) {
            return;
        }

        const previewDocument = safely(
            () => frame.contentDocument
        );

        if (
            !previewDocument ||
            !previewDocument.body ||
            !previewDocument.head
        ) {
            return;
        }

        const isStudioPreview = Boolean(
            previewDocument.querySelector(
                "[data-studio-id], .hero, #profile"
            )
        );

        if (!isStudioPreview) {
            return;
        }

        if (
            optimizedDocuments.has(
                previewDocument
            )
        ) {
            return;
        }

        optimizedDocuments.add(previewDocument);

        safely(() => {
            installPreviewStyles(
                previewDocument
            );
        });

        safely(() => {
            pauseDecorativeSVG(
                previewDocument
            );
        });

        const parent = frame.parentElement;

        if (parent) {
            parent.setAttribute(
                "data-cv-preview-surface",
                ""
            );
        }

        let current = parent;

        for (
            let depth = 0;
            current && depth < 5;
            depth++
        ) {
            if (
                current === document.body
            ) {
                break;
            }

            const style = window.getComputedStyle(
                current
            );

            if (
                isScrollable(style.overflowY) ||
                isScrollable(style.overflowX)
            ) {
                current.setAttribute(
                    "data-cv-preview-surface",
                    ""
                );

                break;
            }

            current = current.parentElement;
        }

        whenIdle(() => {
            if (
                !frame.isConnected ||
                frame.contentDocument !==
                    previewDocument
            ) {
                return;
            }

            safely(() => {
                optimizePreviewGlass(
                    previewDocument
                );
            });
        }, 650);
    }

    function registerFrame(frame) {
        if (
            !frame ||
            frame.tagName !== "IFRAME"
        ) {
            return;
        }

        if (!processedFrames.has(frame)) {
            processedFrames.add(frame);

            frame.addEventListener(
                "load",
                () => {
                    safely(() => {
                        optimizePreview(frame);
                    });
                },
                { passive: true }
            );
        }

        safely(() => {
            optimizePreview(frame);
        });
    }

    function scanExistingFrames() {
        const frames = document.querySelectorAll(
            "iframe[srcdoc], iframe[sandbox]"
        );

        for (const frame of frames) {
            registerFrame(frame);
        }
    }

    function initializeEditor() {
        if (
            editorInitialized ||
            document.documentElement.classList.contains(
                "cv-access-locked"
            )
        ) {
            return;
        }

        editorInitialized = true;

        document.documentElement.setAttribute(
            "data-cv-performance",
            VERSION
        );

        safely(scanExistingFrames);

        whenIdle(() => {
            safely(optimizeEditor);
        }, 400);

        window.setTimeout(() => {
            safely(scanExistingFrames);
            safely(optimizeEditor);
        }, 1200);
    }

    function scheduleInitialization() {
        if (
            editorInitialized ||
            initializationScheduled
        ) {
            return;
        }

        if (
            document.documentElement.classList.contains(
                "cv-access-locked"
            )
        ) {
            return;
        }

        initializationScheduled = true;

        window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
                initializationScheduled = false;
                initializeEditor();
            });
        });
    }

    function observeAuthentication() {
        const root = document.documentElement;

        if (
            !root.classList.contains(
                "cv-access-locked"
            )
        ) {
            scheduleInitialization();
            return;
        }

        const observer = new MutationObserver(() => {
            if (
                root.classList.contains(
                    "cv-access-locked"
                )
            ) {
                return;
            }

            observer.disconnect();

            scheduleInitialization();
        });

        observer.observe(root, {
            attributes: true,
            attributeFilter: ["class"]
        });
    }

    /*
     * Capturing the iframe load event also covers previews
     * recreated dynamically by the original editor.
     */

    document.addEventListener(
        "load",
        (event) => {
            const target = event.target;

            if (
                !target ||
                target.tagName !== "IFRAME"
            ) {
                return;
            }

            safely(() => {
                registerFrame(target);
            });

            if (editorInitialized) {
                whenIdle(() => {
                    safely(optimizeEditor);
                }, 800);
            }
        },
        {
            capture: true,
            passive: true
        }
    );

    /*
     * Re-evaluate layout only after resizing has ended.
     * No wheel, scroll or touchmove handlers.
     */

    let resizeTimer = 0;

    window.addEventListener(
        "resize",
        () => {
            if (!editorInitialized) {
                return;
            }

            window.clearTimeout(resizeTimer);

            resizeTimer = window.setTimeout(() => {
                whenIdle(() => {
                    safely(optimizeEditor);
                }, 750);
            }, 260);
        },
        { passive: true }
    );

    function start() {
        safely(observeAuthentication);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            start,
            { once: true }
        );
    } else {
        start();
    }
})();
