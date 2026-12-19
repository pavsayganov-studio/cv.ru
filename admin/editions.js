/* CV Studio 2.2.0 — Independent Editions */

(() => {
    "use strict";

    const EDITIONS = Object.freeze({
        ru: Object.freeze({
            code: "RU",
            name: "Русский",
            file: "index.html"
        }),

        en: Object.freeze({
            code: "EN",
            name: "English",
            file: "en.html"
        }),

        "pt-BR": Object.freeze({
            code: "BR",
            name: "Português (Brasil)",
            file: "pt-BR.html"
        })
    });

    const requested = new URL(location.href)
        .searchParams.get("lang");

    const current = Object.prototype.hasOwnProperty.call(
        EDITIONS,
        requested
    ) ? requested : "ru";

    const edition = EDITIONS[current];

    let panel;
    let menu;
    let trigger;
    let sessionTrigger;

    let activeSession = null;
    let observedSelector = null;
    let resizeObserver = null;

    const create = (tag, className, text) => {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;
    };

    const editionURL = (language) => {
        const url = new URL(location.href);

        url.search = "";
        url.hash = "";
        url.searchParams.set("lang", language);

        return url.href;
    };

    const previewURL = () => {
        return new URL(
            "../" + edition.file,
            location.href
        ).href;
    };

    const updateTitle = () => {
        const expected =
            "CV Studio · " +
            edition.name +
            " · " +
            edition.file;

        if (document.title !== expected) {
            document.title = expected;
        }
    };

    const reposition = () => {
        if (!activeSession || !activeSession.isConnected) {
            return;
        }

        const rectangle =
            activeSession.getBoundingClientRect();

        const bottom = Math.max(
            16,
            window.innerHeight - rectangle.top + 12
        );

        panel.style.setProperty(
            "--cve-session-bottom",
            bottom + "px"
        );
    };

    const setOpen = (open, restoreFocus = false) => {
        panel.dataset.open = open ? "true" : "false";

        menu.hidden = !open;

        trigger.setAttribute(
            "aria-expanded",
            String(open)
        );

        if (sessionTrigger) {
            sessionTrigger.setAttribute(
                "aria-expanded",
                String(open)
            );
        }

        if (open) {
            reposition();

            const currentLink = menu.querySelector(
                '[aria-current="page"]'
            );

            if (currentLink) {
                currentLink.focus({
                    preventScroll: true
                });
            }
        } else if (restoreFocus) {
            const target =
                sessionTrigger && sessionTrigger.isConnected
                    ? sessionTrigger
                    : trigger;

            target.focus({
                preventScroll: true
            });
        }
    };

    const toggle = () => {
        setOpen(panel.dataset.open !== "true");
    };

    const createPanel = () => {
        panel = create("div");
        panel.id = "cve-panel";
        panel.dataset.open = "false";

        trigger = create("button", "cve-trigger");
        trigger.type = "button";

        trigger.setAttribute("aria-expanded", "false");
        trigger.setAttribute("aria-controls", "cve-menu");

        trigger.setAttribute(
            "aria-label",
            "Выбрать языковую редакцию. " + edition.name
        );

        const label = create("span", "cve-trigger-label");

        label.append(
            create("span", "cve-code", edition.code),
            create("span", "", edition.name)
        );

        const file = create(
            "span",
            "cve-active-file",
            edition.file
        );

        const chevron = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg"
        );

        chevron.setAttribute("class", "cve-chevron");
        chevron.setAttribute("viewBox", "0 0 24 24");
        chevron.setAttribute("fill", "none");
        chevron.setAttribute("stroke", "currentColor");
        chevron.setAttribute("stroke-width", "1.8");
        chevron.setAttribute("stroke-linecap", "round");
        chevron.setAttribute("stroke-linejoin", "round");
        chevron.setAttribute("aria-hidden", "true");

        const path = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "path"
        );

        path.setAttribute("d", "m6 9 6 6 6-6");

        chevron.append(path);
        trigger.append(label, file, chevron);

        trigger.addEventListener("click", toggle);

        menu = create("nav", "cve-menu");
        menu.id = "cve-menu";
        menu.hidden = true;

        menu.setAttribute(
            "aria-label",
            "Языковые редакции резюме"
        );

        const heading = create("div", "cve-heading");

        heading.append(
            create(
                "p",
                "cve-title",
                "Языковые редакции"
            ),

            create(
                "p",
                "cve-subtitle",
                "Выберите версию резюме для редактирования."
            )
        );

        const list = create("div", "cve-list");

        for (const [language, item] of Object.entries(EDITIONS)) {
            const link = create("a", "cve-option");

            link.href = editionURL(language);

            link.dataset.language = language;

            const code = create(
                "span",
                "cve-code",
                item.code
            );

            const content = create("span");

            const name = create(
                "span",
                "cve-option-name",
                item.name
            );

            const filename = create(
                "span",
                "cve-option-file",
                item.file
            );

            content.append(name, filename);

            link.append(code, content);

            if (language === current) {
                link.setAttribute("aria-current", "page");

                const check = create(
                    "span",
                    "cve-check",
                    "✓"
                );

                check.setAttribute("aria-hidden", "true");

                link.append(check);
            }

            link.addEventListener("click", (event) => {
                if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    event.altKey
                ) {
                    return;
                }

                event.preventDefault();

                if (language === current) {
                    setOpen(false, true);
                    return;
                }

                if (activeSession) {
                    const accepted = window.confirm(
                        "Открыть редакцию «" + item.name + "»?\n\n" +
                        "Текущий файл: " + edition.file + "\n" +
                        "Новый файл: " + item.file + "\n\n" +
                        "Перед переходом опубликуйте важные изменения. " +
                        "Для новой редакции потребуется повторный вход."
                    );

                    if (!accepted) {
                        return;
                    }
                }

                location.assign(editionURL(language));
            });

            list.append(link);
        }

        const notice = create(
            "p",
            "cve-notice",
            "Текст каждой редакции хранится отдельно. " +
            "Изменения не переводятся и не копируются " +
            "в другие языковые версии. " +
            "Фотография является общей."
        );

        const preview = create(
            "a",
            "cve-preview"
        );

        preview.href = previewURL();
        preview.target = "_blank";
        preview.rel = "noopener noreferrer";

        preview.append(
            create("span", "", "Открыть опубликованную версию"),
            create("span", "", "↗")
        );

        menu.append(heading, list, notice, preview);
        panel.append(trigger, menu);

        document.body.append(panel);
    };

    const findLanguageSelector = (session) => {
        return Array.from(
            session.querySelectorAll("select")
        ).find((select) => {
            const values = Array.from(
                select.options
            ).map((item) => item.value);

            return (
                values.includes("ru") &&
                values.includes("en") &&
                values.includes("pt-BR")
            );
        });
    };

    const attachToSession = () => {
        const session = document.getElementById("cv-session");

        if (!session) {
            if (activeSession) {
                activeSession = null;
                observedSelector = null;
                sessionTrigger = null;

                if (resizeObserver) {
                    resizeObserver.disconnect();
                    resizeObserver = null;
                }

                panel.classList.remove("cve-authenticated");
                setOpen(false);
            }

            return;
        }

        if (
            activeSession === session &&
            sessionTrigger &&
            sessionTrigger.isConnected
        ) {
            return;
        }

        const selector = findLanguageSelector(session);

        if (!selector) {
            return;
        }

        if (
            selector.value &&
            selector.value !== current
        ) {
            console.error(
                "[CV Studio] Несоответствие активной редакции.",
                {
                    expected: current,
                    actual: selector.value
                }
            );

            return;
        }

        activeSession = session;
        observedSelector = selector;

        sessionTrigger = create(
            "button",
            "",
            edition.code + " · " + edition.file + " ▾"
        );

        sessionTrigger.type = "button";
        sessionTrigger.id = "cve-session-trigger";

        sessionTrigger.title =
            "Редактируется: " +
            edition.name +
            " — " +
            edition.file;

        sessionTrigger.setAttribute(
            "aria-label",
            "Активная редакция: " +
            edition.name +
            ". Изменить язык"
        );

        sessionTrigger.setAttribute(
            "aria-controls",
            "cve-menu"
        );

        sessionTrigger.setAttribute(
            "aria-expanded",
            "false"
        );

        sessionTrigger.addEventListener("click", toggle);

        selector.insertAdjacentElement(
            "afterend",
            sessionTrigger
        );

        observedSelector.classList.add(
            "cve-original-selector"
        );

        panel.classList.add("cve-authenticated");

        setOpen(false);
        updateTitle();

        if (resizeObserver) {
            resizeObserver.disconnect();
        }

        if ("ResizeObserver" in window) {
            resizeObserver = new ResizeObserver(reposition);
            resizeObserver.observe(session);
        }

        reposition();
    };

    const init = () => {
        if (document.getElementById("cve-panel")) {
            return;
        }

        createPanel();
        updateTitle();
        attachToSession();

        const observer = new MutationObserver(() => {
            if (
                !activeSession ||
                !activeSession.isConnected ||
                !sessionTrigger ||
                !sessionTrigger.isConnected
            ) {
                attachToSession();
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        document.addEventListener(
            "pointerdown",
            (event) => {
                if (panel.dataset.open !== "true") {
                    return;
                }

                if (
                    panel.contains(event.target) ||
                    (
                        sessionTrigger &&
                        sessionTrigger.contains(event.target)
                    )
                ) {
                    return;
                }

                setOpen(false);
            },
            true
        );

        document.addEventListener(
            "keydown",
            (event) => {
                if (
                    event.key === "Escape" &&
                    panel.dataset.open === "true"
                ) {
                    event.preventDefault();
                    setOpen(false, true);
                }
            }
        );

        window.addEventListener(
            "resize",
            reposition,
            { passive: true }
        );

        window.addEventListener(
            "pageshow",
            () => {
                attachToSession();
                updateTitle();
            }
        );
    };

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );
    } else {
        init();
    }
})();
