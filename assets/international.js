/* CV Studio International 2.0 */

(() => {
    "use strict";

    const LANGUAGES = [
        {
            id: "ru",
            code: "RU",
            name: "Русский",
            file: "./"
        },
        {
            id: "en",
            code: "EN",
            name: "English",
            file: "./en.html"
        },
        {
            id: "pt-BR",
            code: "PT",
            name: "Português (Brasil)",
            file: "./pt-BR.html"
        }
    ];

    const current =
        LANGUAGES.find(
            item =>
                item.id.toLowerCase() ===
                document.documentElement.lang.toLowerCase()
        ) || LANGUAGES[0];

    const labels = {
        ru: {
            title: "Выбрать язык",
            caption: "Язык сайта"
        },
        en: {
            title: "Choose language",
            caption: "Language"
        },
        "pt-BR": {
            title: "Selecionar idioma",
            caption: "Idioma"
        }
    }[current.id];

    function svg(content, className = "") {
        return (
            '<svg class="' + className + '" ' +
            'viewBox="0 0 24 24" aria-hidden="true">' +
            content +
            "</svg>"
        );
    }

    function createLanguageMenu() {
        if (
            document.querySelector(".cv-language")
        ) {
            return;
        }

        const topbar = document.querySelector(".topbar");

        if (!topbar) {
            return;
        }

        const wrapper = document.createElement("div");

        wrapper.className = "cv-language";

        const button = document.createElement("button");

        button.type = "button";
        button.className = "cv-language-trigger";

        button.setAttribute(
            "aria-label",
            labels.title
        );

        button.setAttribute(
            "aria-expanded",
            "false"
        );

        button.setAttribute(
            "aria-controls",
            "cv-language-menu"
        );

        button.innerHTML =
            svg(
                '<circle cx="12" cy="12" r="9"/>' +
                '<path d="M3 12h18M12 3a15 15 0 0 0 0 18' +
                'M12 3a15 15 0 0 1 0 18"/>',
                "cv-language-globe"
            ) +
            "<span>" + current.code + "</span>" +
            svg(
                '<path d="m6 9 6 6 6-6"/>',
                "cv-language-chevron"
            );

        wrapper.appendChild(button);

        const printButton = topbar.querySelector(
            '[data-print], .print-button, .print-btn,' +
            ' button[onclick*="print"],' +
            ' button[id*="print" i]'
        );

        const target =
            topbar.querySelector(
                ".topbar-actions, .header-actions," +
                " .topbar-controls, .nav-actions"
            ) ||
            (printButton && printButton.parentElement) ||
            topbar.querySelector(
                ".topbar-inner, .topbar-content," +
                " .header-inner, .container"
            ) ||
            topbar;

        target.appendChild(wrapper);

        const menu = document.createElement("div");

        menu.id = "cv-language-menu";
        menu.className = "cv-language-menu";
        menu.hidden = true;

        const caption = document.createElement("div");

        caption.className = "cv-language-caption";
        caption.textContent = labels.caption;

        menu.appendChild(caption);

        const links = [];

        for (const item of LANGUAGES) {
            const link = document.createElement("a");

            link.className = "cv-language-option";
            link.hreflang = item.id;
            link.lang = item.id;

            link.href =
                item.file + location.hash;

            const code = document.createElement("span");

            code.className = "cv-language-code";
            code.textContent = item.code;

            const name = document.createElement("span");

            name.textContent = item.name;

            link.append(code, name);

            if (item.id === current.id) {
                link.setAttribute(
                    "aria-current",
                    "page"
                );

                const check = document.createElement(
                    "span"
                );

                check.className = "cv-language-check";

                check.innerHTML = svg(
                    '<path d="m5 12 4 4L19 6"/>'
                );

                link.appendChild(check);
            }

            menu.appendChild(link);
            links.push(link);
        }

        document.body.appendChild(menu);

        function positionMenu() {
            if (menu.hidden) {
                return;
            }

            const rect = button.getBoundingClientRect();

            const width = menu.offsetWidth;

            const left = Math.max(
                12,
                Math.min(
                    window.innerWidth - width - 12,
                    rect.right - width
                )
            );

            menu.style.left = left + "px";

            menu.style.top = Math.max(
                8,
                Math.min(
                    rect.bottom + 9,
                    window.innerHeight -
                        menu.offsetHeight - 10
                )
            ) + "px";
        }

        function close() {
            if (menu.hidden) {
                return;
            }

            menu.hidden = true;

            button.setAttribute(
                "aria-expanded",
                "false"
            );

            window.removeEventListener(
                "scroll",
                close,
                true
            );
        }

        function open() {
            menu.hidden = false;

            button.setAttribute(
                "aria-expanded",
                "true"
            );

            for (let i = 0; i < links.length; i++) {
                links[i].href =
                    LANGUAGES[i].file +
                    location.hash;
            }

            positionMenu();

            window.addEventListener(
                "scroll",
                close,
                {
                    capture: true,
                    passive: true
                }
            );
        }

        button.addEventListener("click", () => {
            if (menu.hidden) {
                open();
            } else {
                close();
            }
        });

        button.addEventListener(
            "keydown",
            event => {
                if (
                    event.key === "ArrowDown"
                ) {
                    event.preventDefault();

                    open();

                    links[0].focus({
                        preventScroll: true
                    });
                }
            }
        );

        menu.addEventListener(
            "keydown",
            event => {
                const index = links.indexOf(
                    document.activeElement
                );

                if (
                    event.key === "ArrowDown" ||
                    event.key === "ArrowUp"
                ) {
                    event.preventDefault();

                    const direction =
                        event.key === "ArrowDown"
                            ? 1
                            : -1;

                    links[
                        (
                            index +
                            direction +
                            links.length
                        ) % links.length
                    ].focus({
                        preventScroll: true
                    });
                }
            }
        );

        document.addEventListener(
            "pointerdown",
            event => {
                if (
                    !wrapper.contains(event.target) &&
                    !menu.contains(event.target)
                ) {
                    close();
                }
            }
        );

        document.addEventListener(
            "focusin",
            event => {
                if (
                    !wrapper.contains(event.target) &&
                    !menu.contains(event.target)
                ) {
                    close();
                }
            }
        );

        document.addEventListener(
            "keydown",
            event => {
                if (
                    event.key === "Escape" &&
                    !menu.hidden
                ) {
                    close();

                    button.focus({
                        preventScroll: true
                    });
                }
            }
        );

        window.addEventListener(
            "resize",
            positionMenu,
            { passive: true }
        );
    }

    function installPortrait() {
        const hero = document.querySelector(".hero");

        if (
            !hero ||
            hero.querySelector(".cv-portrait")
        ) {
            return;
        }

        const image = new Image();

        image.className = "cv-portrait-image";

        image.alt =
            current.id === "ru"
                ? "Павел Сайганов"
                : "Pavel Sayganov";

        image.width = 960;
        image.height = 960;
        image.decoding = "async";

        image.addEventListener(
            "load",
            () => {
                const portrait = document.createElement(
                    "figure"
                );

                portrait.className = "cv-portrait";

                portrait.appendChild(image);

                const decorationSelectors = [
                    ".hero-orbit",
                    ".hero-orbits",
                    ".hero-orbital",
                    ".hero-art",
                    ".hero-decoration",
                    ".orbital-art",
                    ".hero-visual",
                    ".orbit-visual",
                    ".hero-graphic",
                    ".hero-illustration",
                    ".orbital-visual"
                ];

                const decorations =
                    hero.querySelectorAll(
                        decorationSelectors.join(",")
                    );

                for (const decoration of decorations) {
                    if (
                        !decoration.querySelector(
                            "h1, .hero-role, .hero-summary"
                        )
                    ) {
                        decoration.setAttribute(
                            "data-cv-original-decoration",
                            ""
                        );
                    }
                }

                for (const graphic of hero.querySelectorAll("svg")) {
                    if (
                        graphic.closest(
                            "a, button, .hero-actions," +
                            " .hero-status, .metric," +
                            " .print-contacts"
                        )
                    ) {
                        continue;
                    }

                    const rect =
                        graphic.getBoundingClientRect();

                    if (
                        rect.width >= 120 &&
                        rect.height >= 120 &&
                        graphic.querySelector(
                            "circle, ellipse, animateTransform"
                        )
                    ) {
                        graphic.setAttribute(
                            "data-cv-original-decoration",
                            ""
                        );
                    }
                }

                const heading = hero.querySelector("h1");

                const copy =
                    hero.querySelector(
                        ".hero-content, .hero-copy," +
                        " .hero-main, .hero-text," +
                        " .hero-info"
                    ) ||
                    (heading && heading.parentElement);

                const mobile = window.matchMedia(
                    "(max-width: 740px)"
                );

                hero.classList.add("cv-has-portrait");

                if (copy && copy !== hero) {
                    copy.setAttribute(
                        "data-cv-hero-copy",
                        ""
                    );
                }

                function positionPortrait() {
                    if (
                        mobile.matches &&
                        copy &&
                        copy !== hero
                    ) {
                        if (
                            portrait.parentElement !== copy
                        ) {
                            copy.prepend(portrait);
                        }

                        return;
                    }

                    if (
                        portrait.parentElement !== hero
                    ) {
                        hero.appendChild(portrait);
                    }

                    if (
                        copy &&
                        copy !== hero
                    ) {
                        const copyRect =
                            copy.getBoundingClientRect();

                        const portraitRect =
                            portrait.getBoundingClientRect();

                        const available = Math.max(
                            220,
                            Math.floor(
                                portraitRect.left -
                                copyRect.left -
                                35
                            )
                        );

                        copy.style.setProperty(
                            "--cv-available-copy",
                            available + "px"
                        );
                    }
                }

                positionPortrait();

                let frame = 0;

                window.addEventListener(
                    "resize",
                    () => {
                        if (frame) {
                            return;
                        }

                        frame = requestAnimationFrame(
                            () => {
                                frame = 0;
                                positionPortrait();
                            }
                        );
                    },
                    { passive: true }
                );
            },
            { once: true }
        );

        image.src = new URL(
            "./assets/portrait.webp",
            document.baseURI
        ).href;
    }

    function start() {
        createLanguageMenu();
        installPortrait();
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
