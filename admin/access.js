/* CV Studio — Access Control 1.1 */

(() => {
    "use strict";

    const PROJECT = {
    "owner": "pavsayganov-studio",
    "repository": "cv.ru",
    "branch": "main",
    "file": "index.html",
    "application": "./admin.js",
    "module": false,
    "needsDOMContentLoaded": false,
    "needsWindowLoad": false
};

    const VERSION = "2.0.0";

    
    /* CV International — language selection */

    const CVI_FILES = Object.freeze({
        "ru": "index.html",
        "en": "en.html",
        "pt-BR": "pt-BR.html"
    });

    const requestedLanguage =
        new URLSearchParams(
            window.location.search
        ).get("lang");

    const activeLanguage =
        Object.prototype.hasOwnProperty.call(
            CVI_FILES,
            requestedLanguage
        )
        ? requestedLanguage
        : "ru";

    PROJECT.file = CVI_FILES[activeLanguage];

    const CVI_CONFIG_URL = new URL(
        "./config.json",
        document.baseURI
    );

    const CVI_RUSSIAN_PATH =
        "/repos/" +
        encodeURIComponent(PROJECT.owner) +
        "/" +
        encodeURIComponent(PROJECT.repository) +
        "/contents/index.html";

    const API_ORIGIN = "https://api.github.com";

    const REPOSITORY_PATH =
        "/repos/" +
        encodeURIComponent(PROJECT.owner) +
        "/" +
        encodeURIComponent(PROJECT.repository);

    const CONTENT_PATH =
        REPOSITORY_PATH +
        "/contents/" +
        PROJECT.file
            .split("/")
            .map(encodeURIComponent)
            .join("/");

    const TOKEN_CREATION_URL =
        "https://github.com/settings/personal-access-tokens/new";

    const originalFetch = window.fetch.bind(window);

    const originalTitle = document.title;

    let accessToken = "";
    let authorized = false;
    let accountName = "";

    let remaining = null;
    let limit = null;

    let accessRoot = null;
    let sessionRoot = null;
    let applicationStarted = false;

    let loginPending = false;
    let loginAbort = null;

    let observer = null;

    const originalNodes = document.createDocumentFragment();

    const icons = {
        lock:
            '<rect x="5" y="10" width="14" height="11" rx="3"/>' +
            '<path d="M8 10V7a4 4 0 0 1 8 0v3"/>' +
            '<path d="M12 14v3"/>',

        shield:
            '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/>' +
            '<path d="m9 12 2 2 4-4"/>',

        key:
            '<circle cx="8" cy="15" r="5"/>' +
            '<path d="m11.5 11.5 9-9M17 6l3 3M14 9l2 2"/>',

        eye:
            '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>' +
            '<circle cx="12" cy="12" r="3"/>',

        eyeOff:
            '<path d="m3 3 18 18"/>' +
            '<path d="M10 5a9 9 0 0 1 2 0c6.5 0 10 7 10 7a17 17 0 0 1-3 4"/>' +
            '<path d="M6 6a19 19 0 0 0-4 6s3.5 7 10 7a10 10 0 0 0 5-1.5"/>',

        external:
            '<path d="M14 3h7v7M10 14 21 3"/>' +
            '<path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',

        arrow:
            '<path d="M5 12h14M12 5l7 7-7 7"/>',

        back:
            '<path d="M19 12H5M12 5l-7 7 7 7"/>',

        error:
            '<circle cx="12" cy="12" r="9"/>' +
            '<path d="M12 8v5M12 16h.01"/>',

        repository:
            '<path d="M5 4a2 2 0 0 1 2-2h12v17H7a2 2 0 0 0-2 2V4Z"/>' +
            '<path d="M5 20a2 2 0 0 0 2 2h12M10 6h5M10 10h4"/>',

        logout:
            '<path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5"/>' +
            '<path d="M16 7l5 5-5 5M21 12H9"/>'
    };

    function icon(name) {
        return (
            '<svg viewBox="0 0 24 24" aria-hidden="true" ' +
            'focusable="false">' +
            (icons[name] || "") +
            "</svg>"
        );
    }

    function get(id) {
        return document.getElementById(id);
    }

    function rememberRate(response) {
        const available = response.headers.get(
            "x-ratelimit-remaining"
        );

        const maximum = response.headers.get(
            "x-ratelimit-limit"
        );

        if (available !== null) {
            remaining = Number(available);
        }

        if (maximum !== null) {
            limit = Number(maximum);
        }

        updateSession();
    }

    function updateSession() {
        if (!sessionRoot) {
            return;
        }

        const name = sessionRoot.querySelector(".cs-name");
        const rate = sessionRoot.querySelector(".cs-remaining");

        if (name) {
            name.textContent = "@" + accountName;
        }

        if (rate) {
            if (
                Number.isFinite(remaining) &&
                Number.isFinite(limit) &&
                remaining !== null &&
                limit !== null
            ) {
                rate.textContent =
                    "API · " +
                    remaining.toLocaleString("ru-RU") +
                    " / " +
                    limit.toLocaleString("ru-RU");
            } else {
                rate.textContent = "GitHub подключён";
            }
        }
    }

    function rateError(response) {
        const reset = Number(
            response.headers.get("x-ratelimit-reset")
        );

        if (reset > 0) {
            const time = new Date(reset * 1000)
                .toLocaleTimeString("ru-RU");

            return (
                "Исчерпан лимит авторизованных запросов GitHub. " +
                "Повторите после " + time + "."
            );
        }

        return (
            "GitHub временно ограничил запросы. " +
            "Попробуйте немного позже."
        );
    }

    async function githubRequest(path, token, signal) {
        const response = await originalFetch(
            API_ORIGIN + path,
            {
                method: "GET",
                headers: {
                    "Accept": "application/vnd.github+json",
                    "Authorization": "Bearer " + token,
                    "X-GitHub-Api-Version": "2022-11-28"
                },
                cache: "no-store",
                credentials: "omit",
                redirect: "error",
                referrerPolicy: "no-referrer",
                signal
            }
        );

        rememberRate(response);

        if (
            response.status === 429 ||
            (
                response.status === 403 &&
                response.headers.get(
                    "x-ratelimit-remaining"
                ) === "0"
            )
        ) {
            throw new Error(rateError(response));
        }

        if (response.status === 401) {
            throw new Error(
                "Недействительный или просроченный токен GitHub. " +
                "Проверьте токен и повторите попытку."
            );
        }

        if (response.status === 403) {
            throw new Error(
                "GitHub отказал в доступе. Проверьте настройки " +
                "токена и разрешения репозитория."
            );
        }

        if (response.status === 404) {
            throw new Error(
                "Репозиторий недоступен для этого токена. " +
                "Выберите " + PROJECT.repository +
                " в настройках доступа GitHub."
            );
        }

        if (!response.ok) {
            throw new Error(
                "Ошибка подключения к GitHub. Код: " +
                response.status + "."
            );
        }

        return response.json();
    }

    function showError(text) {
        const element = get("ca-error");
        const message = get("ca-error-message");

        if (!element || !message) {
            return;
        }

        message.textContent = text;
        element.hidden = !text;
    }

    function setLoading(active) {
        const button = get("ca-submit");
        const input = get("ca-token");
        const eye = get("ca-eye");

        if (!button || !input || !eye) {
            return;
        }

        button.disabled = active;
        input.disabled = active;
        eye.disabled = active;

        button.setAttribute(
            "aria-busy",
            active ? "true" : "false"
        );

        if (active) {
            button.innerHTML =
                '<span class="ca-spinner"></span>' +
                '<span>Проверяем доступ…</span>';
        } else {
            button.innerHTML =
                '<span>Войти в CV Studio</span>' +
                icon("arrow");
        }
    }

    function isTokenValidFormat(token) {
        return /^(github_pat_|ghp_)[A-Za-z0-9_]+$/.test(
            token
        ) && token.length >= 30 && token.length <= 500;
    }

    async function login(event) {
        event.preventDefault();

        if (loginPending || authorized) {
            return;
        }

        const input = get("ca-token");

        if (!input) {
            return;
        }

        const token = input.value.trim();

        showError("");

        if (!isTokenValidFormat(token)) {
            showError(
                "Введите корректный персональный токен GitHub, " +
                "начинающийся с github_pat_ или ghp_."
            );

            input.focus();
            return;
        }

        if (
            location.protocol !== "https:" &&
            location.hostname !== "localhost" &&
            location.hostname !== "127.0.0.1"
        ) {
            showError(
                "Для авторизации необходимо защищённое HTTPS-соединение."
            );
            return;
        }

        loginPending = true;
        loginAbort = new AbortController();

        const timeout = setTimeout(() => {
            if (loginAbort) {
                loginAbort.abort();
            }
        }, 25000);

        setLoading(true);

        try {
            const user = await githubRequest(
                "/user",
                token,
                loginAbort.signal
            );

            if (!user || !user.login || !user.id) {
                throw new Error(
                    "GitHub не подтвердил личность пользователя."
                );
            }

            const repository = await githubRequest(
                REPOSITORY_PATH,
                token,
                loginAbort.signal
            );

            const expectedRepository = (
                PROJECT.owner +
                "/" +
                PROJECT.repository
            ).toLowerCase();

            if (
                !repository ||
                !repository.full_name ||
                repository.full_name.toLowerCase() !==
                    expectedRepository
            ) {
                throw new Error(
                    "GitHub вернул неожиданный репозиторий."
                );
            }

            const permissions = repository.permissions || {};

            const canEdit =
                permissions.admin === true ||
                permissions.push === true ||
                permissions.maintain === true;

            if (!canEdit) {
                throw new Error(
                    "Доступ запрещён. Аккаунт @" +
                    user.login +
                    " не имеет права записи в репозиторий."
                );
            }

            if (repository.archived || repository.disabled) {
                throw new Error(
                    "Репозиторий архивирован или отключён."
                );
            }

            accessToken = token;
            accountName = user.login;
            authorized = true;

            input.value = "";

            await startApplication();

        } catch (error) {
            accessToken = "";
            authorized = false;
            accountName = "";

            if (applicationStarted) {
                window.location.reload();
                return;
            }

            let message;

            if (error.name === "AbortError") {
                message =
                    "GitHub не ответил вовремя. " +
                    "Проверьте подключение и попробуйте снова.";
            } else if (error instanceof TypeError) {
                message =
                    "Не удалось подключиться к GitHub. " +
                    "Проверьте интернет-соединение.";
            } else {
                message =
                    error.message ||
                    "Не удалось выполнить авторизацию.";
            }

            showError(message);

            if (input) {
                input.value = "";
                input.type = "password";
            }

        } finally {
            clearTimeout(timeout);

            loginPending = false;
            loginAbort = null;

            if (!authorized) {
                setLoading(false);

                const field = get("ca-token");

                if (field) {
                    field.focus();
                }
            }
        }
    }

    function installAuthenticatedFetch() {
        window.fetch = async function(input, init) {
            let url;

            try {
                const address =
                    input instanceof Request
                        ? input.url
                        : String(input);

                url = new URL(address, document.baseURI);

            } catch {
                return originalFetch(input, init);
            }

            
            /* CV International — per-language config */

            if (
                url.origin === CVI_CONFIG_URL.origin &&
                url.pathname === CVI_CONFIG_URL.pathname
            ) {
                const response = await originalFetch(
                    input,
                    init
                );

                if (!response.ok) {
                    return response;
                }

                const config = await response.json();

                config.file = PROJECT.file;

                return new Response(
                    JSON.stringify(config),
                    {
                        status: 200,
                        headers: {
                            "Content-Type":
                                "application/json; charset=utf-8"
                        }
                    }
                );
            }

            if (
                url.origin === API_ORIGIN &&
                url.pathname === CVI_RUSSIAN_PATH &&
                PROJECT.file !== "index.html"
            ) {
                throw new Error(
                    "Редактор запросил неправильную языковую версию. " +
                    "Публикация остановлена."
                );
            }

            if (url.origin !== API_ORIGIN) {
                return originalFetch(input, init);
            }

            const isProjectFile =
                url.pathname === CONTENT_PATH;

            if (!isProjectFile) {
                return originalFetch(input, init);
            }

            if (!authorized || !accessToken) {
                throw new Error(
                    "Сеанс авторизации завершён."
                );
            }

            const request = new Request(input, init);
            const method = request.method.toUpperCase();

            if (method !== "GET" && method !== "PUT") {
                throw new Error(
                    "Недопустимая операция с файлом резюме."
                );
            }

            if (
                method === "GET" &&
                url.searchParams.has("ref") &&
                url.searchParams.get("ref") !== PROJECT.branch
            ) {
                throw new Error(
                    "Запрошена неизвестная ветка репозитория."
                );
            }

            const headers = new Headers(request.headers);

            headers.set(
                "Authorization",
                "Bearer " + accessToken
            );

            headers.set(
                "X-GitHub-Api-Version",
                "2022-11-28"
            );

            if (!headers.has("Accept")) {
                headers.set(
                    "Accept",
                    "application/vnd.github+json"
                );
            }

            const authenticatedRequest = new Request(
                request,
                {
                    headers,
                    cache: "no-store",
                    credentials: "omit",
                    redirect: "error",
                    referrerPolicy: "no-referrer"
                }
            );

            const response = await originalFetch(
                authenticatedRequest
            );

            rememberRate(response);

            if (response.status === 401) {
                clearCredentials();

                window.alert(
                    "Срок действия токена истёк или токен отозван. " +
                    "Выполните вход повторно."
                );

                window.location.reload();
            }

            return response;
        };
    }

    function findPublicationTokenFields() {
        return Array.from(
            document.querySelectorAll(
                'input[type="password"],' +
                'input[id*="token" i],' +
                'input[name*="token" i],' +
                'input[placeholder*="github_pat" i],' +
                'input[placeholder*="ghp_" i]'
            )
        ).filter((field) => {
            if (
                field.id === "ca-token" ||
                field.closest("#cv-access")
            ) {
                return false;
            }

            const identity = [
                field.id,
                field.name,
                field.placeholder,
                field.getAttribute("aria-label")
            ].filter(Boolean).join(" ");

            return /token|github_pat|ghp_|токен/i.test(
                identity
            );
        });
    }

    function syncPublicationFields() {
        if (!authorized || !accessToken) {
            return;
        }

        for (const field of findPublicationTokenFields()) {
            if (
                field.type !== "password" ||
                !field.isConnected ||
                field.getClientRects().length === 0
            ) {
                continue;
            }

            if (field.value === "") {
                field.autocomplete = "off";
                field.value = accessToken;

                field.dispatchEvent(
                    new Event("input", {
                        bubbles: true
                    })
                );

                field.dispatchEvent(
                    new Event("change", {
                        bubbles: true
                    })
                );
            }
        }
    }

    function connectPublicationForm() {
        let scheduled = false;

        function scheduleSync() {
            if (scheduled || !authorized) {
                return;
            }

            scheduled = true;

            requestAnimationFrame(() => {
                scheduled = false;
                syncPublicationFields();
            });
        }

        observer = new MutationObserver(scheduleSync);

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: [
                "open",
                "hidden",
                "aria-hidden"
            ]
        });

        document.addEventListener(
            "click",
            scheduleSync
        );

        document.addEventListener(
            "keydown",
            scheduleSync
        );

        document.addEventListener(
            "focusin",
            scheduleSync
        );

        scheduleSync();
    }

    function clearCredentials() {
        authorized = false;
        accessToken = "";
        accountName = "";

        if (observer) {
            observer.disconnect();
            observer = null;
        }

        if (loginAbort) {
            loginAbort.abort();
            loginAbort = null;
        }

        for (const field of findPublicationTokenFields()) {
            field.value = "";
        }

        const loginField = get("ca-token");

        if (loginField) {
            loginField.value = "";
        }

        window.fetch = originalFetch;
    }

    function logout() {
        const confirmed = window.confirm(
            "Выйти из CV Studio?\n\n" +
            "Токен будет удалён из памяти этой вкладки. " +
            "Локальный черновик останется в браузере."
        );

        if (!confirmed) {
            return;
        }

        clearCredentials();

        document.documentElement.classList.add(
            "cv-access-locked"
        );

        window.location.reload();
    }

    function createSessionPanel() {
        sessionRoot = document.createElement("aside");

        sessionRoot.id = "cv-session";

        sessionRoot.setAttribute(
            "aria-label",
            "Текущий сеанс GitHub"
        );

        sessionRoot.innerHTML = `
            <span
                class="cs-status"
                aria-hidden="true"
            ></span>

            <div class="cs-info">
                <span class="cs-name"></span>
                <span class="cs-remaining"></span>
            </div>

            <button
                type="button"
                class="cs-logout"
                title="Завершить сеанс"
                aria-label="Выйти из CV Studio"
            >
                ${icon("logout")}
                <span>Выйти</span>
            </button>
        `;

        sessionRoot
            .querySelector(".cs-logout")
            .addEventListener("click", logout);

        document.body.appendChild(sessionRoot);

        updateSession();
    }

    function loadOriginalApplication() {
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");

            const address = new URL(
                PROJECT.application,
                document.baseURI
            );

            if (address.origin !== location.origin) {
                reject(
                    new Error(
                        "Недопустимый адрес приложения."
                    )
                );

                return;
            }

            address.searchParams.set(
                "cv_access",
                VERSION
            );

            script.src = address.href;
            script.async = false;

            if (PROJECT.module) {
                script.type = "module";
            }

            script.onload = () => {
                resolve();
            };

            script.onerror = () => {
                reject(
                    new Error(
                        "Не удалось загрузить редактор CV Studio."
                    )
                );
            };

            document.head.appendChild(script);
        });
    }

    async function startApplication() {
        if (
            applicationStarted ||
            !authorized ||
            !accessToken
        ) {
            return;
        }

        applicationStarted = true;

        installAuthenticatedFetch();

        if (accessRoot) {
            accessRoot.remove();
            accessRoot = null;
        }

        document.body.appendChild(originalNodes);

        document.title = originalTitle;

        document.documentElement.classList.remove(
            "cv-access-locked"
        );

        await loadOriginalApplication();

        if (PROJECT.needsDOMContentLoaded) {
            document.dispatchEvent(
                new Event("DOMContentLoaded", {
                    bubbles: true
                })
            );
        }

        if (PROJECT.needsWindowLoad) {
            window.dispatchEvent(
                new Event("load")
            );
        }

        createSessionPanel();

        setupInternationalStudio();

        connectPublicationForm();

        requestAnimationFrame(() => {
            window.dispatchEvent(
                new Event("resize")
            );
        });
    }


    /* CV International — Hero photography */

    function setupInternationalStudio() {
        if (
            !sessionRoot ||
            document.getElementById("cvi-language")
        ) {
            return;
        }

        const language = document.createElement(
            "select"
        );

        language.id = "cvi-language";
        language.className = "cvi-language";

        language.title = "Язык редактируемого резюме";

        language.setAttribute(
            "aria-label",
            "Язык редактируемого резюме"
        );

        const options = [
            ["ru", "RU"],
            ["en", "EN"],
            ["pt-BR", "PT-BR"]
        ];

        for (const [value, label] of options) {
            const option = document.createElement(
                "option"
            );

            option.value = value;
            option.textContent = label;
            option.selected = value === activeLanguage;

            language.appendChild(option);
        }

        language.addEventListener(
            "change",
            () => {
                const selected = language.value;

                if (selected === activeLanguage) {
                    return;
                }

                if (
                    !window.confirm(
                        "Перейти к другой языковой версии?\n\n" +
                        "Сначала опубликуйте важные изменения. " +
                        "После перехода потребуется повторный вход."
                    )
                ) {
                    language.value = activeLanguage;
                    return;
                }

                const address = new URL(
                    window.location.href
                );

                address.searchParams.set(
                    "lang",
                    selected
                );

                address.hash = "";

                window.location.assign(
                    address.href
                );
            }
        );

        const photo = document.createElement(
            "button"
        );

        photo.type = "button";
        photo.className = "cvi-photo";

        photo.title = "Фотография в Hero";

        photo.setAttribute(
            "aria-label",
            "Настроить фотографию в Hero"
        );

        photo.innerHTML =
            '<svg viewBox="0 0 24 24" aria-hidden="true">' +
            '<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2' +
            'v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9' +
            'a2 2 0 0 1 2-2Z"/>' +
            '<circle cx="12" cy="13" r="4"/>' +
            '</svg><span>Фотография</span>';

        const logout = sessionRoot.querySelector(
            ".cs-logout"
        );

        sessionRoot.insertBefore(
            language,
            logout
        );

        sessionRoot.insertBefore(
            photo,
            logout
        );

        photo.addEventListener(
            "click",
            openPortraitEditor
        );

        document.title =
            "CV Studio · " +
            activeLanguage.toUpperCase();

        /*
         * Ensure local site shortcuts point to the
         * selected language when they use the root URL.
         */

        if (activeLanguage !== "ru") {
            for (
                const link of document.querySelectorAll(
                    'a[href="../"], a[href="../index.html"]'
                )
            ) {
                if (
                    !link.closest("#cv-access")
                ) {
                    link.href =
                        "../" + PROJECT.file;
                }
            }
        }
    }

    async function portraitRequest(
        method,
        body
    ) {
        if (
            !authorized ||
            !accessToken
        ) {
            throw new Error(
                "Выполните вход повторно."
            );
        }

        const path =
            API_ORIGIN +
            REPOSITORY_PATH +
            "/contents/assets/portrait.webp";

        const address =
            method === "GET"
                ? path +
                    "?ref=" +
                    encodeURIComponent(
                        PROJECT.branch
                    )
                : path;

        if (
            !["GET", "PUT", "DELETE"].includes(
                method
            )
        ) {
            throw new Error(
                "Неизвестная операция."
            );
        }

        const headers = {
            "Authorization":
                "Bearer " + accessToken,

            "Accept":
                "application/vnd.github+json",

            "X-GitHub-Api-Version":
                "2022-11-28"
        };

        const request = {
            method,
            headers,
            cache: "no-store",
            credentials: "omit",
            redirect: "error",
            referrerPolicy: "no-referrer"
        };

        if (body) {
            headers["Content-Type"] =
                "application/json";

            request.body = JSON.stringify(body);
        }

        const response = await originalFetch(
            address,
            request
        );

        rememberRate(response);

        if (
            response.status === 404 &&
            method === "GET"
        ) {
            return null;
        }

        if (response.status === 401) {
            throw new Error(
                "Токен недействителен или отозван."
            );
        }

        if (
            response.status === 403 ||
            response.status === 429
        ) {
            if (
                response.headers.get(
                    "x-ratelimit-remaining"
                ) === "0"
            ) {
                throw new Error(
                    rateError(response)
                );
            }

            throw new Error(
                "GitHub отказал в доступе. " +
                "Проверьте разрешение Contents: Read and write."
            );
        }

        if (
            response.status === 409 ||
            response.status === 422
        ) {
            throw new Error(
                "Фотография изменилась в репозитории " +
                "или ветка защищена. " +
                "Закройте окно и откройте его повторно."
            );
        }

        if (!response.ok) {
            throw new Error(
                "Ошибка GitHub: " +
                response.status + "."
            );
        }

        return response.json();
    }

    function openPortraitEditor() {
        if (
            !authorized ||
            !accessToken
        ) {
            return;
        }

        const existing =
            document.getElementById(
                "cvi-dialog"
            );

        if (existing) {
            if (!existing.open) {
                existing.showModal();
            }

            return;
        }

        const dialog = document.createElement(
            "dialog"
        );

        dialog.id = "cvi-dialog";

        dialog.setAttribute(
            "aria-labelledby",
            "cvi-title"
        );

        dialog.innerHTML = `
            <div class="cvi-head">
                <div>
                    <div class="cvi-eyebrow">
                        CV Studio · Hero
                    </div>

                    <h2 id="cvi-title">
                        Фотография профиля
                    </h2>

                    <p class="cvi-description">
                        Единая фотография для русской,
                        английской и бразильской версий сайта.
                    </p>
                </div>

                <button
                    class="cvi-close"
                    type="button"
                    id="cvi-close"
                    aria-label="Закрыть"
                >×</button>
            </div>

            <div class="cvi-preview">

                <div class="cvi-ring">

                    <canvas
                        id="cvi-canvas"
                        width="960"
                        height="960"
                        aria-label="Предпросмотр фотографии"
                    ></canvas>

                </div>

            </div>

            <div class="cvi-controls">

                <div class="cvi-upload-row">

                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        id="cvi-file"
                        hidden
                    >

                    <button
                        type="button"
                        class="cvi-upload"
                        id="cvi-upload"
                    >
                        Выбрать фотографию
                    </button>

                    <button
                        type="button"
                        class="cvi-reset"
                        id="cvi-reset"
                    >
                        Сбросить
                    </button>

                    <span class="cvi-hint">
                        JPG, PNG, WebP · до 20 МБ
                    </span>

                </div>

                <div class="cvi-slider">

                    <label for="cvi-scale">
                        Масштаб
                    </label>

                    <input
                        id="cvi-scale"
                        type="range"
                        min="100"
                        max="350"
                        value="100"
                        step="1"
                    >

                    <output id="cvi-scale-value">
                        100%
                    </output>

                </div>

                <div class="cvi-slider">

                    <label for="cvi-horizontal">
                        По горизонтали
                    </label>

                    <input
                        id="cvi-horizontal"
                        type="range"
                        min="-100"
                        max="100"
                        value="0"
                        step="1"
                    >

                    <output id="cvi-horizontal-value">
                        0
                    </output>

                </div>

                <div class="cvi-slider">

                    <label for="cvi-vertical">
                        По вертикали
                    </label>

                    <input
                        id="cvi-vertical"
                        type="range"
                        min="-100"
                        max="100"
                        value="0"
                        step="1"
                    >

                    <output id="cvi-vertical-value">
                        0
                    </output>

                </div>

                <p class="cvi-hint">
                    Перемещайте фотографию мышью или пальцем.
                    Для лучшего качества используйте исходное
                    изображение от 1000 × 1000 пикселей.
                </p>

                <p class="cvi-hint">
                    Публикация фотографии выполняется отдельно
                    от публикации текста резюме.
                </p>

            </div>

            <div
                id="cvi-message"
                class="cvi-message"
                role="status"
                aria-live="polite"
            ></div>

            <div class="cvi-footer">

                <button
                    type="button"
                    id="cvi-remove"
                    class="cvi-remove"
                    disabled
                >
                    Удалить фото
                </button>

                <button
                    type="button"
                    id="cvi-save"
                    class="cvi-save"
                    disabled
                >
                    Опубликовать фото
                </button>

            </div>
        `;

        document.body.appendChild(dialog);

        dialog.showModal();

        const getElement = id =>
            dialog.querySelector("#" + id);

        const canvas = getElement("cvi-canvas");

        const context = canvas.getContext(
            "2d",
            { alpha: false }
        );

        const fileInput = getElement("cvi-file");
        const upload = getElement("cvi-upload");
        const save = getElement("cvi-save");
        const remove = getElement("cvi-remove");
        const close = getElement("cvi-close");
        const reset = getElement("cvi-reset");

        const scale = getElement("cvi-scale");

        const horizontal =
            getElement("cvi-horizontal");

        const vertical =
            getElement("cvi-vertical");

        const status = getElement("cvi-message");

        let bitmap = null;
        let currentSha = null;

        let busy = false;
        let ready = false;
        let drag = null;
        let renderFrame = 0;

        function message(
            text,
            type = "info"
        ) {
            status.textContent = text;

            status.dataset.visible =
                text ? "true" : "false";

            status.dataset.error =
                type === "error"
                    ? "true"
                    : "false";

            status.dataset.success =
                type === "success"
                    ? "true"
                    : "false";
        }

        function refreshControls() {
            upload.disabled = busy || !ready;
            fileInput.disabled = busy || !ready;

            save.disabled =
                busy || !ready || !bitmap;

            remove.disabled =
                busy || !ready || !currentSha;

            scale.disabled = busy || !bitmap;

            horizontal.disabled =
                busy || !bitmap;

            vertical.disabled =
                busy || !bitmap;

            reset.disabled = busy || !bitmap;
            close.disabled = busy;

            save.textContent = busy
                ? "Подождите…"
                : "Опубликовать фото";
        }

        function setBusy(value) {
            busy = value;

            refreshControls();
        }

        function resetPosition() {
            scale.value = "100";
            horizontal.value = "0";
            vertical.value = "0";

            draw();
        }

        function geometry() {
            if (!bitmap) {
                return null;
            }

            const size = canvas.width;

            const fit = Math.max(
                size / bitmap.width,
                size / bitmap.height
            );

            const zoom =
                Number(scale.value) / 100;

            const width =
                bitmap.width * fit * zoom;

            const height =
                bitmap.height * fit * zoom;

            const maxX = Math.max(
                0,
                (width - size) / 2
            );

            const maxY = Math.max(
                0,
                (height - size) / 2
            );

            return {
                width,
                height,
                maxX,
                maxY,

                x:
                    (size - width) / 2 +
                    maxX *
                    Number(horizontal.value) /
                    100,

                y:
                    (size - height) / 2 +
                    maxY *
                    Number(vertical.value) /
                    100
            };
        }

        function draw() {
            const size = canvas.width;

            context.fillStyle = "#18375e";

            context.fillRect(
                0,
                0,
                size,
                size
            );

            if (bitmap) {
                const area = geometry();

                context.imageSmoothingEnabled = true;
                context.imageSmoothingQuality = "high";

                context.drawImage(
                    bitmap,
                    area.x,
                    area.y,
                    area.width,
                    area.height
                );
            } else {
                const gradient =
                    context.createLinearGradient(
                        0,
                        0,
                        size,
                        size
                    );

                gradient.addColorStop(
                    0,
                    "#315b95"
                );

                gradient.addColorStop(
                    1,
                    "#11294c"
                );

                context.fillStyle = gradient;

                context.fillRect(
                    0,
                    0,
                    size,
                    size
                );

                context.fillStyle = "#e1efff";

                context.font =
                    "600 260px Arial, sans-serif";

                context.textAlign = "center";
                context.textBaseline = "middle";

                context.fillText(
                    "ПС",
                    size / 2,
                    size / 2 + 10
                );
            }

            getElement(
                "cvi-scale-value"
            ).textContent =
                scale.value + "%";

            getElement(
                "cvi-horizontal-value"
            ).textContent =
                horizontal.value;

            getElement(
                "cvi-vertical-value"
            ).textContent =
                vertical.value;
        }

        function scheduleDraw() {
            if (renderFrame) {
                return;
            }

            renderFrame = requestAnimationFrame(
                () => {
                    renderFrame = 0;
                    draw();
                }
            );
        }

        async function decodeImage(blob) {
            if (
                typeof createImageBitmap !==
                "function"
            ) {
                throw new Error(
                    "Для обработки фотографии нужен " +
                    "современный браузер."
                );
            }

            const decoded = await createImageBitmap(
                blob,
                {
                    imageOrientation: "from-image"
                }
            );

            if (
                decoded.width < 100 ||
                decoded.height < 100 ||
                decoded.width * decoded.height >
                    65000000
            ) {
                decoded.close();

                throw new Error(
                    "Неподходящее разрешение фотографии."
                );
            }

            if (bitmap) {
                bitmap.close();
            }

            bitmap = decoded;

            resetPosition();
        }

        async function loadCurrentPhoto() {
            setBusy(true);

            message(
                "Загружаем текущую фотографию…"
            );

            try {
                const data = await portraitRequest(
                    "GET"
                );

                if (!dialog.isConnected) {
                    return;
                }

                if (data) {
                    currentSha = data.sha;

                    if (
                        !data.content ||
                        data.encoding !== "base64"
                    ) {
                        throw new Error(
                            "Не удалось прочитать фотографию."
                        );
                    }

                    const binary = atob(
                        data.content.replace(
                            /\s/g,
                            ""
                        )
                    );

                    const bytes = new Uint8Array(
                        binary.length
                    );

                    for (
                        let i = 0;
                        i < binary.length;
                        i++
                    ) {
                        bytes[i] =
                            binary.charCodeAt(i);
                    }

                    const blob = new Blob(
                        [bytes],
                        {
                            type: "image/webp"
                        }
                    );

                    await decodeImage(blob);
                }

                ready = true;

                message("");

            } catch (error) {
                message(
                    error.message ||
                    "Не удалось загрузить фотографию.",
                    "error"
                );

            } finally {
                setBusy(false);
            }
        }

        for (
            const control of [
                scale,
                horizontal,
                vertical
            ]
        ) {
            control.addEventListener(
                "input",
                scheduleDraw
            );
        }

        canvas.addEventListener(
            "pointerdown",
            event => {
                if (
                    !bitmap ||
                    busy
                ) {
                    return;
                }

                const rect =
                    canvas.getBoundingClientRect();

                drag = {
                    id: event.pointerId,

                    x: event.clientX,
                    y: event.clientY,

                    horizontal:
                        Number(horizontal.value),

                    vertical:
                        Number(vertical.value),

                    ratio:
                        canvas.width / rect.width,

                    geometry: geometry()
                };

                canvas.setPointerCapture(
                    event.pointerId
                );
            }
        );

        canvas.addEventListener(
            "pointermove",
            event => {
                if (
                    !drag ||
                    event.pointerId !== drag.id ||
                    busy
                ) {
                    return;
                }

                const dx =
                    (event.clientX - drag.x) *
                    drag.ratio;

                const dy =
                    (event.clientY - drag.y) *
                    drag.ratio;

                if (drag.geometry.maxX > 0) {
                    horizontal.value =
                        String(
                            Math.round(
                                drag.horizontal +
                                dx /
                                drag.geometry.maxX *
                                100
                            )
                        );
                }

                if (drag.geometry.maxY > 0) {
                    vertical.value =
                        String(
                            Math.round(
                                drag.vertical +
                                dy /
                                drag.geometry.maxY *
                                100
                            )
                        );
                }

                scheduleDraw();
            }
        );

        const stopDragging = () => {
            drag = null;
        };

        canvas.addEventListener(
            "pointerup",
            stopDragging
        );

        canvas.addEventListener(
            "pointercancel",
            stopDragging
        );

        canvas.addEventListener(
            "lostpointercapture",
            stopDragging
        );

        upload.addEventListener(
            "click",
            () => {
                fileInput.click();
            }
        );

        reset.addEventListener(
            "click",
            resetPosition
        );

        fileInput.addEventListener(
            "change",
            async () => {
                const file = fileInput.files[0];

                if (!file) {
                    return;
                }

                fileInput.value = "";

                if (
                    ![
                        "image/jpeg",
                        "image/png",
                        "image/webp"
                    ].includes(file.type)
                ) {
                    message(
                        "Выберите JPG, PNG или WebP.",
                        "error"
                    );

                    return;
                }

                if (
                    file.size >
                    20 * 1024 * 1024
                ) {
                    message(
                        "Размер файла превышает 20 МБ.",
                        "error"
                    );

                    return;
                }

                setBusy(true);

                try {
                    await decodeImage(file);

                    message(
                        "Фотография подготовлена. " +
                        "Настройте положение и нажмите " +
                        "«Опубликовать фото»."
                    );

                } catch (error) {
                    message(
                        error.message ||
                        "Не удалось открыть изображение.",
                        "error"
                    );

                } finally {
                    setBusy(false);
                }
            }
        );

        function encodeWebP(quality) {
            return new Promise(
                (resolve, reject) => {
                    canvas.toBlob(
                        blob => {
                            if (
                                !blob ||
                                blob.type !== "image/webp"
                            ) {
                                reject(
                                    new Error(
                                        "Браузер не поддерживает " +
                                        "экспорт WebP."
                                    )
                                );

                                return;
                            }

                            resolve(blob);
                        },
                        "image/webp",
                        quality
                    );
                }
            );
        }

        function blobToBase64(blob) {
            return new Promise(
                (resolve, reject) => {
                    const reader = new FileReader();

                    reader.onload = () => {
                        const value = String(
                            reader.result
                        );

                        resolve(
                            value.split(",")[1]
                        );
                    };

                    reader.onerror = () => {
                        reject(
                            new Error(
                                "Не удалось обработать файл."
                            )
                        );
                    };

                    reader.readAsDataURL(blob);
                }
            );
        }

        save.addEventListener(
            "click",
            async () => {
                if (
                    !bitmap ||
                    busy ||
                    !ready
                ) {
                    return;
                }

                setBusy(true);

                message(
                    "Оптимизация и публикация фотографии…"
                );

                try {
                    draw();

                    let blob = await encodeWebP(
                        .91
                    );

                    if (blob.size > 650000) {
                        blob = await encodeWebP(
                            .84
                        );
                    }

                    if (blob.size > 900000) {
                        blob = await encodeWebP(
                            .75
                        );
                    }

                    if (blob.size > 950000) {
                        throw new Error(
                            "Изображение слишком сложное. " +
                            "Выберите другую фотографию."
                        );
                    }

                    const content =
                        await blobToBase64(blob);

                    const body = {
                        message:
                            "Update shared CV Hero portrait",

                        branch: PROJECT.branch,
                        content
                    };

                    if (currentSha) {
                        body.sha = currentSha;
                    }

                    const response =
                        await portraitRequest(
                            "PUT",
                            body
                        );

                    if (
                        !response ||
                        !response.content ||
                        !response.content.sha
                    ) {
                        throw new Error(
                            "GitHub не подтвердил загрузку."
                        );
                    }

                    currentSha =
                        response.content.sha;

                    const kilobytes = Math.round(
                        blob.size / 1024
                    );

                    message(
                        "Фотография отправлена в GitHub. " +
                        "960 × 960 px · WebP · " +
                        kilobytes +
                        " КБ. После сборки GitHub Pages " +
                        "она появится во всех версиях сайта.",
                        "success"
                    );

                } catch (error) {
                    message(
                        error.message ||
                        "Не удалось опубликовать фотографию.",
                        "error"
                    );

                } finally {
                    setBusy(false);
                }
            }
        );

        remove.addEventListener(
            "click",
            async () => {
                if (
                    !currentSha ||
                    busy ||
                    !ready
                ) {
                    return;
                }

                if (
                    !window.confirm(
                        "Удалить фотографию со всех " +
                        "языковых версий сайта?\n\n" +
                        "В Hero снова появится " +
                        "декоративный круг."
                    )
                ) {
                    return;
                }

                setBusy(true);

                try {
                    await portraitRequest(
                        "DELETE",
                        {
                            message:
                                "Remove shared CV Hero portrait",

                            sha: currentSha,

                            branch: PROJECT.branch
                        }
                    );

                    currentSha = null;

                    if (bitmap) {
                        bitmap.close();
                        bitmap = null;
                    }

                    resetPosition();

                    message(
                        "Фотография удалена из текущей " +
                        "версии сайта. Изменение появится " +
                        "после сборки GitHub Pages.",
                        "success"
                    );

                } catch (error) {
                    message(
                        error.message ||
                        "Не удалось удалить фотографию.",
                        "error"
                    );

                } finally {
                    setBusy(false);
                }
            }
        );

        close.addEventListener(
            "click",
            () => {
                if (!busy) {
                    dialog.close();
                }
            }
        );

        dialog.addEventListener(
            "cancel",
            event => {
                if (busy) {
                    event.preventDefault();
                }
            }
        );

        dialog.addEventListener(
            "close",
            () => {
                if (bitmap) {
                    bitmap.close();
                    bitmap = null;
                }

                if (renderFrame) {
                    cancelAnimationFrame(
                        renderFrame
                    );
                }

                dialog.remove();
            },
            { once: true }
        );

        draw();

        refreshControls();

        loadCurrentPhoto();
    }


    function renderLogin() {
        document.documentElement.classList.add(
            "cv-access-locked"
        );

        document.title = "Авторизация — CV Studio";

        while (document.body.firstChild) {
            originalNodes.appendChild(
                document.body.firstChild
            );
        }

        accessRoot = document.createElement("main");
        accessRoot.id = "cv-access";

        accessRoot.innerHTML = `
            <div class="ca-shell">

                <header class="ca-header">

                    <div class="ca-brand">

                        <div class="ca-brand-icon">
                            ПС
                        </div>

                        <div>
                            <div class="ca-brand-title">
                                CV Studio
                            </div>

                            <div class="ca-brand-subtitle">
                                Панель управления
                            </div>
                        </div>

                    </div>

                    <a href="../" class="ca-back">
                        ${icon("back")}
                        <span>На сайт</span>
                    </a>

                </header>

                <section class="ca-card">

                    <div class="ca-hero">

                        <div
                            class="ca-orbit"
                            aria-hidden="true"
                        ></div>

                        <div class="ca-private">
                            ${icon("lock")}
                            <span>Доступ по токену</span>
                        </div>

                        <div class="ca-hero-content">

                            <div class="ca-eyebrow">
                                Personal workspace
                            </div>

                            <h1 class="ca-hero-title">
                                Управление<br>
                                <span>сайтом.</span>
                            </h1>

                            <p class="ca-hero-description">
                                Персональное пространство для
                                редактирования контента,
                                предварительного просмотра
                                и публикации изменений.
                            </p>

                        </div>

                        <div class="ca-project">

                            <div class="ca-project-icon">
                                ${icon("repository")}
                            </div>

                            <div class="ca-project-text">

                                <div
                                    class="ca-project-name"
                                    id="ca-project-name"
                                ></div>

                                <div class="ca-project-label">
                                    GitHub Pages · Репозиторий
                                </div>

                            </div>

                        </div>

                    </div>

                    <div class="ca-panel">

                        <div class="ca-lock-icon">
                            ${icon("shield")}
                        </div>

                        <h2 class="ca-title">
                            Вход в CV Studio
                        </h2>

                        <p class="ca-description">
                            Используйте персональный токен GitHub
                            для подтверждения прав доступа
                            к редактору сайта.
                        </p>

                        <form
                            id="ca-form"
                            autocomplete="off"
                            novalidate
                        >

                            <div class="ca-field-label">

                                <label for="ca-token">
                                    Токен GitHub
                                </label>

                                <a
                                    href="${TOKEN_CREATION_URL}"
                                    class="ca-token-link"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    Создать токен
                                    ${icon("external")}
                                </a>

                            </div>

                            <div class="ca-input-wrap">

                                <span class="ca-input-icon">
                                    ${icon("key")}
                                </span>

                                <input
                                    type="password"
                                    id="ca-token"
                                    placeholder="github_pat_••••••••••"
                                    autocomplete="off"
                                    spellcheck="false"
                                    autocapitalize="none"
                                    autocorrect="off"
                                    maxlength="500"
                                    required
                                >

                                <button
                                    type="button"
                                    id="ca-eye"
                                    class="ca-eye"
                                    aria-label="Показать токен"
                                    title="Показать токен"
                                >
                                    ${icon("eye")}
                                </button>

                            </div>

                            <div
                                class="ca-error"
                                id="ca-error"
                                role="alert"
                                aria-live="polite"
                                hidden
                            >
                                ${icon("error")}

                                <span
                                    id="ca-error-message"
                                ></span>
                            </div>

                            <button
                                type="submit"
                                class="ca-submit"
                                id="ca-submit"
                            >
                                <span>Войти в CV Studio</span>
                                ${icon("arrow")}
                            </button>

                        </form>

                        <div class="ca-security">
                            ${icon("shield")}

                            <span>
                                Токен используется только для
                                подключения к GitHub и не сохраняется
                                редактором после завершения сеанса.
                            </span>
                        </div>

                        <details class="ca-help">

                            <summary>
                                Как получить токен доступа?
                            </summary>

                            <ol>

                                <li>
                                    Нажмите «Создать токен»
                                    и авторизуйтесь в GitHub.
                                </li>

                                <li>
                                    В поле
                                    <strong>Token name</strong>
                                    укажите CV Studio.
                                </li>

                                <li>
                                    В разделе
                                    <strong>Repository access</strong>
                                    выберите
                                    <strong>
                                        Only select repositories
                                    </strong>.
                                </li>

                                <li>
                                    Выберите репозиторий
                                    <strong
                                        id="ca-repository-help"
                                    ></strong>.
                                </li>

                                <li>
                                    В разделе
                                    <strong>Permissions</strong>
                                    установите
                                    <strong>
                                        Contents — Read and write
                                    </strong>.
                                </li>

                                <li>
                                    Нажмите
                                    <strong>Generate token</strong>,
                                    скопируйте токен и вставьте
                                    его в поле выше.
                                </li>

                            </ol>

                        </details>

                    </div>

                </section>

                <footer class="ca-footer">

                    <span>
                        © Павел Сайганов
                    </span>

                    <span class="ca-version">
                        CV Studio · ${VERSION}
                    </span>

                </footer>

            </div>
        `;

        document.body.appendChild(accessRoot);

        get("ca-project-name").textContent =
            PROJECT.owner + " / " + PROJECT.repository;

        get("ca-repository-help").textContent =
            PROJECT.repository;

        get("ca-form").addEventListener(
            "submit",
            login
        );

        get("ca-eye").addEventListener(
            "click",
            () => {
                const field = get("ca-token");
                const button = get("ca-eye");

                const hidden = field.type === "password";

                field.type = hidden
                    ? "text"
                    : "password";

                button.innerHTML = hidden
                    ? icon("eyeOff")
                    : icon("eye");

                const label = hidden
                    ? "Скрыть токен"
                    : "Показать токен";

                button.title = label;
                button.setAttribute("aria-label", label);

                field.focus();
            }
        );

        get("ca-token").addEventListener(
            "input",
            () => {
                showError("");
            }
        );

        if (
            window.matchMedia(
                "(min-width: 701px)"
            ).matches
        ) {
            get("ca-token").focus();
        }
    }

    window.addEventListener("pagehide", () => {
        clearCredentials();

        document.documentElement.classList.add(
            "cv-access-locked"
        );
    });

    window.addEventListener("pageshow", (event) => {
        if (event.persisted) {
            window.location.reload();
        }
    });

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            renderLogin,
            { once: true }
        );
    } else {
        renderLogin();
    }

})();
