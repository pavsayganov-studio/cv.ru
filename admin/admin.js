(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const state = {
    config: null,
    sha: "",
    document: null,
    fields: [],
    fieldMap: new Map(),
    section: "hero",
    changes: new Map(),
    undo: [],
    redo: [],
    width: 1440,
    previewDocument: null,
    previewNodes: new Map(),
    highlighted: null,
    draft: null,
    busy: false,
    ready: false,
    draftSaved: false,
    storageAvailable: true,
    confirmCallback: null
  };

  const sections = [
    { id: "hero", title: "Первый экран", icon: "grid" },
    { id: "metrics", title: "Показатели", icon: "layers" },
    { id: "profile", title: "Профиль", icon: "person" },
    { id: "experience", title: "Опыт работы", icon: "work" },
    { id: "skills", title: "Компетенции", icon: "layers" },
    { id: "languages", title: "Языки", icon: "globe" },
    { id: "education", title: "Образование", icon: "edu" },
    { id: "international", title: "География", icon: "globe" },
    { id: "contacts", title: "Контакты", icon: "mail" },
    { id: "navigation", title: "Меню и подписи", icon: "menu" },
    { id: "metadata", title: "SEO и настройки", icon: "settings" }
  ];

  const sectionNames = new Map(sections.map(s => [s.id, s.title]));
  let draftTimer = null;
  let highlightTimer = null;
  let previewGeneration = 0;

  function element(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== "") node.textContent = text;
    return node;
  }

  function icon(name, tiny = false) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.setAttribute("class", tiny ? "icon tiny" : "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    return svg;
  }

  function text(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function toast(message, type = "success", duration = 4500) {
    const node = element("div", "toast " + type);
    node.append(icon(type === "error" ? "info" : "check"), element("span", "", message));
    $("toasts").append(node);
    setTimeout(() => node.remove(), duration);
  }

  function setStatus(message, type = "ready") {
    $("statusText").textContent = message;
    $("topStatus").dataset.state = type;
  }

  function draftKey() {
    const c = state.config;
    return `cv-studio:v1:${c.owner}/${c.repository}:${c.branch}:${c.file}`;
  }

  function apiURL() {
    const c = state.config;
    return "https://api.github.com/repos/" +
      encodeURIComponent(c.owner) + "/" +
      encodeURIComponent(c.repository) + "/contents/" +
      c.file.split("/").map(encodeURIComponent).join("/");
  }

  function gitHeaders() {
    return {
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }

  function decodeBase64(encoded) {
    const binary = atob(encoded.replace(/\s/g, ""));
    const data = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
      data[i] = binary.charCodeAt(i);
    }

    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  }

  function encodeBase64(value) {
    const bytes = new TextEncoder().encode(value);
    let binary = "";

    for (let i = 0; i < bytes.length; i += 16384) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    }

    return btoa(binary);
  }

  function errorMessage(response) {
    if (response.status === 401) {
      return "GitHub отклонил токен. Проверьте его значение и срок действия.";
    }

    if (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0") {
      const reset = Number(response.headers.get("x-ratelimit-reset"));
      const time = reset ? new Date(reset * 1000).toLocaleTimeString("ru-RU") : "";
      return "Исчерпан лимит запросов GitHub API." + (time ? " Повторите после " + time + "." : "");
    }

    if (response.status === 403) {
      return "Недостаточно прав GitHub. Проверьте разрешение Contents: Read and write и правила защиты ветки.";
    }

    if (response.status === 404) {
      return "GitHub не нашёл файл или репозиторий. Проверьте доступ и выбранную ветку.";
    }

    if (response.status === 409) {
      return "Файл изменён в GitHub после открытия редактора. Скачайте текущий HTML, обновите данные и повторите изменения.";
    }

    if (response.status === 422) {
      return "GitHub отклонил изменения. Возможно, файл уже обновлён или ветка защищена.";
    }

    if (response.status === 429) {
      return "Слишком много запросов. Повторите попытку позднее.";
    }

    return `Ошибка GitHub API: ${response.status}.`;
  }

  function sectionFor(node) {
    const parent = node.parentElement;

    if (!parent) return null;

    if (parent.closest(".metrics")) return "metrics";
    if (parent.closest(".hero")) return "hero";
    if (parent.closest("#profile")) return "profile";
    if (parent.closest("#experience")) return "experience";
    if (parent.closest("#skills")) return "skills";
    if (parent.closest("#languages")) return "languages";
    if (parent.closest("#education")) return "education";
    if (parent.closest(".international")) return "international";
    if (parent.closest("#contacts")) return "contacts";
    if (parent.closest(".topbar, .footer, .skip-link")) return "navigation";

    return null;
  }

  function textNodes(doc) {
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const result = [];

    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;

      if (!parent || !node.nodeValue.trim()) continue;

      if (parent.closest("script, style, svg, noscript, template, .sprite")) continue;

      if (!sectionFor(node)) continue;

      const value = node.nodeValue.trim();

      if (/^[·•–—,.;:]+$/.test(value)) continue;

      result.push(node);
    }

    return result;
  }

  function indexIn(elementNode, selector) {
    if (!elementNode) return 0;
    return $$(selector, elementNode.ownerDocument).indexOf(elementNode) + 1;
  }

  function nearestIndex(parent, selector) {
    return indexIn(parent.closest(selector), selector);
  }

  function groupFor(node, section) {
    const p = node.parentElement;

    if (section === "hero") {
      if (p.closest(".hero-status")) return "Статус и формат работы";
      if (p.closest(".hero-actions")) return "Кнопки";
      if (p.closest(".print-contacts")) return "Печатная версия";
      return "Основная информация";
    }

    if (section === "metrics") {
      return "Показатель " + nearestIndex(p, ".metric");
    }

    if (section === "profile") {
      if (p.closest(".profile-point")) {
        return "Направление " + nearestIndex(p, ".profile-point");
      }
      return "О специалисте";
    }

    if (section === "experience") {
      const job = p.closest(".job");

      if (!job) return "Заголовок раздела";

      const company = text(job.querySelector(".company")?.textContent);
      return `${indexIn(job, ".job")}. ${company || "Место работы"}`;
    }

    if (section === "skills") {
      const group = p.closest(".skill-group");
      return group ? text(group.querySelector("h3")?.textContent) : "Заголовок раздела";
    }

    if (section === "languages") {
      const language = p.closest(".language");
      if (language) return text(language.querySelector("dt")?.textContent);
      return "Общая информация";
    }

    if (section === "education") {
      const item = p.closest(".education-item");
      if (item) return "Образование " + indexIn(item, ".education-item");
      return "Заголовок раздела";
    }

    if (section === "international") {
      const item = p.closest(".region-item");
      if (item) return text(item.querySelector("h3")?.textContent);
      return "Заголовок раздела";
    }

    if (section === "contacts") return "Контактный блок";

    if (section === "navigation") {
      if (p.closest(".footer")) return "Нижняя часть страницы";
      if (p.closest(".navigation")) return "Навигация";
      return "Панель сайта";
    }

    return sectionNames.get(section) || "Содержание";
  }

  function labelFor(node) {
    const p = node.parentElement;

    if (p.closest(".metric-value")) {
      return p.matches(".metric-value > span") ? "Знак или единица измерения" : "Значение";
    }

    if (p.closest(".metric-label")) return "Подпись показателя";
    if (p.closest(".availability")) return "Статус";
    if (p.closest(".remote")) return "Формат работы";
    if (p.closest(".hero-role")) return "Профессиональная роль";
    if (p.closest(".hero-summary")) return p.closest("strong") ? "Ключевой акцент" : "Краткое описание";
    if (p.closest("h1")) return "Имя и фамилия";
    if (p.closest(".job-title")) return "Должность";
    if (p.closest(".company")) return "Компания";
    if (p.closest(".job-date")) return "Период работы";
    if (p.closest(".job-context")) return "Отрасль или регион";
    if (p.closest(".job-summary")) return "Описание должности";

    if (p.closest(".achievements li")) {
      const li = p.closest(".achievements li");
      const number = Array.from(li.parentElement.children).indexOf(li) + 1;

      if (p.closest(".result")) return `Результат ${number} · показатель`;
      if (p.closest("strong")) return `Результат ${number} · акцент`;
      return `Результат ${number}`;
    }

    if (p.closest(".tag")) return "Ключевая компетенция";
    if (p.closest(".profile-text")) {
      const n = nearestIndex(p, ".profile-text");
      return `Абзац ${n}` + (p.closest("strong, .emphasis") ? " · акцент" : "");
    }

    if (p.closest(".profile-point h3")) return "Направление";
    if (p.closest(".profile-point p")) return "Описание";
    if (p.closest(".skill-group h3")) return "Категория";
    if (p.closest(".skill-list li")) return "Навык";
    if (p.closest(".language dt")) return "Язык";
    if (p.closest(".language dd")) return "Уровень владения";
    if (p.closest(".language-note")) return "Дополнительная информация";
    if (p.closest(".education-year")) return "Год обучения";
    if (p.closest(".education-detail")) return "Описание программы";
    if (p.closest(".education-item h3")) return "Программа или квалификация";
    if (p.closest(".education-item p")) return "Учебное заведение";
    if (p.closest(".region-code")) return "Код страны";
    if (p.closest(".region-item h3")) return "Страна";
    if (p.closest(".region-item p")) return "Описание опыта";
    if (p.closest(".brand-name")) return "Имя в меню";
    if (p.closest(".monogram")) return "Монограмма";
    if (p.closest(".contact-link")) return "Контакт";
    if (p.closest(".button, button")) return "Текст кнопки";
    if (p.closest(".footer-name")) return "Имя в подвале";
    if (p.closest(".footer")) return "Подпись";
    if (p.closest("h2")) return "Заголовок раздела";
    if (p.closest("h3")) return "Заголовок";
    if (p.closest("a")) return "Текст ссылки";
    if (p.closest("strong")) return "Выделенный текст";
    if (p.closest("p")) return "Описание";

    return "Текст";
  }

  function registerField(field) {
    field.value = field.original;
    state.fields.push(field);
    state.fieldMap.set(field.id, field);
  }

  function buildFields(doc) {
    state.fields = [];
    state.fieldMap.clear();
    state.changes.clear();
    state.undo = [];
    state.redo = [];

    const nodes = textNodes(doc);

    nodes.forEach((node, index) => {
      const original = node.nodeValue;
      const leading = original.match(/^\s*/)[0];
      const trailing = original.match(/\s*$/)[0];
      const value = original.trim();
      const section = sectionFor(node);

      registerField({
        id: "text-" + index,
        type: "text",
        section,
        group: groupFor(node, section),
        label: labelFor(node),
        original: text(value),
        node,
        raw: original,
        leading,
        trailing,
        previewIndex: index,
        multiline: value.length > 58 || !!node.parentElement.closest(
          ".job-summary, .profile-text, .achievements, .hero-summary, .skill-list, .language-note"
        )
      });
    });

    const metaSelectors = [
      ["title", "Заголовок вкладки браузера", "textContent"],
      ['meta[name="description"]', "Описание для поисковых систем", "content"],
      ['meta[name="author"]', "Автор", "content"],
      ['meta[property="og:title"]', "Заголовок при публикации ссылки", "content"],
      ['meta[property="og:description"]', "Описание при публикации ссылки", "content"],
      ['meta[property="profile:first_name"]', "Имя", "content"],
      ['meta[property="profile:last_name"]', "Фамилия", "content"]
    ];

    metaSelectors.forEach(([selector, label, attr], index) => {
      const node = doc.querySelector(selector);
      if (!node) return;

      registerField({
        id: "meta-" + index,
        type: "meta",
        section: "metadata",
        group: "Поисковые системы и социальные сети",
        label,
        original: attr === "textContent" ? node.textContent : node.getAttribute(attr) || "",
        node,
        attr,
        multiline: label.includes("Описание")
      });
    });

    const links = $$('a[href^="mailto:"], a[href^="https://"], a[href^="tel:"]', doc);
    const uniqueLinks = new Map();

    links.forEach(link => {
      const href = link.getAttribute("href");
      if (!uniqueLinks.has(href)) uniqueLinks.set(href, []);
      uniqueLinks.get(href).push(link);
    });

    let linkIndex = 0;

    uniqueLinks.forEach((nodesForLink, href) => {
      const isMail = href.startsWith("mailto:");
      const isPhone = href.startsWith("tel:");

      registerField({
        id: "link-" + linkIndex++,
        type: "link",
        section: "contacts",
        group: "Адреса ссылок",
        label: isMail ? "Адрес электронной почты" : isPhone ? "Телефон" : "Telegram / ссылка",
        original: isMail ? href.slice(7) : isPhone ? href.slice(4) : href,
        nodes: nodesForLink,
        protocol: isMail ? "mailto:" : isPhone ? "tel:" : "https:",
        note: isMail
          ? "Изменяет адрес назначения всех кнопок электронной почты."
          : isPhone
            ? "Изменяет адрес назначения телефонных ссылок."
            : "Полная HTTPS-ссылка, например https://t.me/paveletty",
        multiline: false
      });
    });

    $$("time[datetime]", doc).forEach((node, index) => {
      registerField({
        id: "date-" + index,
        type: "attribute",
        section: "metadata",
        group: "Машиночитаемые даты",
        label: text(node.textContent),
        original: node.getAttribute("datetime"),
        node,
        attr: "datetime",
        note: "Формат: ГГГГ, ГГГГ-ММ или ГГГГ-ММ-ДД.",
        multiline: false
      });
    });

    $$("a[aria-label], button[aria-label]", doc).forEach((node, index) => {
      const label = node.getAttribute("aria-label");
      if (!label) return;

      registerField({
        id: "aria-" + index,
        type: "attribute",
        section: "metadata",
        group: "Доступность интерфейса",
        label: text(node.textContent).slice(0, 65) || "Описание элемента",
        original: label,
        node,
        attr: "aria-label",
        multiline: label.length > 60
      });
    });

    const structured = doc.querySelector('script[type="application/ld+json"]');

    if (structured) {
      try {
        const parsed = JSON.parse(structured.textContent);

        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const properties = [
            ["name", "Полное имя"],
            ["givenName", "Имя"],
            ["familyName", "Фамилия"],
            ["jobTitle", "Текущая должность"],
            ["description", "Описание профиля"],
            ["email", "Электронная почта"],
            ["worksFor.name", "Работодатель"]
          ];

          properties.forEach(([path, label], index) => {
            const parts = path.split(".");
            let value = parsed;

            for (const key of parts) {
              if (!value || typeof value !== "object") {
                value = undefined;
                break;
              }
              value = value[key];
            }

            if (typeof value !== "string") return;

            registerField({
              id: "structured-" + index,
              type: "structured",
              section: "metadata",
              group: "Структурированные данные Schema.org",
              label,
              original: value,
              node: structured,
              path,
              multiline: value.length > 65,
              note: path === "email" ? "Адрес с префиксом mailto:" : ""
            });
          });
        }
      } catch {
        toast("Не удалось прочитать Schema.org. Исходные данные сохранены.", "error");
      }
    }
  }

  function validate(field) {
    const value = field.value.trim();

    if (field.type === "link") {
      if (field.protocol === "mailto:") {
        if (!/^[^\s@<>?&#]+@[^\s@<>?&#]+\.[^\s@<>?&#]+$/u.test(value)) {
          return "Введите корректный адрес электронной почты.";
        }
      }

      if (field.protocol === "tel:" && !/^\+?[0-9 ()-]{5,30}$/.test(value)) {
        return "Введите корректный номер телефона.";
      }

      if (field.protocol === "https:") {
        try {
          const parsed = new URL(value);
          if (parsed.protocol !== "https:" || !parsed.hostname) {
            return "Введите корректную HTTPS-ссылку.";
          }
        } catch {
          return "Введите корректную ссылку.";
        }
      }
    }

    if (field.attr === "datetime") {
      if (!/^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(value)) {
        return "Проверьте формат даты.";
      }
    }

    if (field.type === "meta" && field.attr === "textContent" && !value) {
      return "Заголовок вкладки не может быть пустым.";
    }

    return "";
  }

  function applyField(field) {
    const changed = field.value !== field.original;

    if (field.type === "text") {
      field.node.nodeValue = changed
        ? field.leading + field.value + field.trailing
        : field.raw;

      const preview = state.previewNodes.get(field.id);

      if (preview) {
        preview.textContent = field.node.nodeValue;
      }
    }

    if (field.type === "meta") {
      if (field.attr === "textContent") {
        field.node.textContent = field.value;
      } else {
        field.node.setAttribute(field.attr, field.value);
      }
    }

    if (field.type === "attribute") {
      field.node.setAttribute(field.attr, field.value);
    }

    if (field.type === "link" && !validate(field)) {
      const href = field.protocol === "https:"
        ? field.value.trim()
        : field.protocol + field.value.trim();

      field.nodes.forEach(node => node.setAttribute("href", href));
    }

    if (changed) state.changes.set(field.id, field.value);
    else state.changes.delete(field.id);
  }

  function serializedDocument() {
    const copy = state.document.cloneNode(true);
    const structured = copy.querySelector('script[type="application/ld+json"]');

    if (structured) {
      const changedStructured = state.fields.filter(
        field => field.type === "structured" && state.changes.has(field.id)
      );

      if (changedStructured.length) {
        const data = JSON.parse(structured.textContent);

        changedStructured.forEach(field => {
          const path = field.path.split(".");
          let target = data;

          for (let i = 0; i < path.length - 1; i++) {
            target = target[path[i]];
          }

          target[path[path.length - 1]] = field.value;
        });

        structured.textContent = "\n" +
          JSON.stringify(data, null, 2)
            .replace(/</g, "\\u003c")
            .replace(/>/g, "\\u003e")
            .replace(/&/g, "\\u0026") + "\n";
      }
    }

    return "<!DOCTYPE html>\n" + copy.documentElement.outerHTML + "\n";
  }

  function renderNavigation() {
    const nav = $("sectionNav");
    nav.replaceChildren();

    sections.forEach(section => {
      const button = element("button", "nav-item");
      button.type = "button";
      button.dataset.section = section.id;

      if (section.id === state.section) {
        button.classList.add("active");
        button.setAttribute("aria-current", "true");
      }

      const count = state.fields.filter(
        field => field.section === section.id && state.changes.has(field.id)
      ).length;

      button.append(icon(section.icon), element("span", "", section.title));

      if (count) {
        button.append(element("span", "nav-count", String(count)));
      }

      button.addEventListener("click", () => {
        $("search").value = "";
        state.section = section.id;
        closeMenu();
        setMobileView(false);
        renderNavigation();
        renderEditor();
        scrollPreviewToSection(section.id);
      });

      nav.append(button);
    });
  }

  function fitTextarea(input) {
    if (input.tagName !== "TEXTAREA") return;
    input.style.height = "auto";
    input.style.height = Math.min(Math.max(input.scrollHeight + 2, 47), 380) + "px";
  }

  function refreshFieldUI(field) {
    const wrapper = $("wrap-" + field.id);
    if (!wrapper) return;

    const error = validate(field);
    wrapper.classList.toggle("changed", state.changes.has(field.id));
    wrapper.classList.toggle("invalid", !!error);

    const reset = wrapper.querySelector(".field-reset");
    if (reset) reset.hidden = !state.changes.has(field.id);

    const note = wrapper.querySelector(".field-note");

    if (note) {
      note.textContent = error || field.note || "";
      note.hidden = !note.textContent;
    }

    const input = $("input-" + field.id);
    if (input) input.setAttribute("aria-invalid", String(!!error));
  }

  function renderEditor() {
    if (!state.ready) return;

    const editor = $("editorBody");
    const query = $("search").value.trim().toLocaleLowerCase("ru-RU");

    const fields = state.fields.filter(field => {
      if (!query) return field.section === state.section;

      return [
        field.value,
        field.label,
        field.group,
        sectionNames.get(field.section)
      ].some(value => String(value).toLocaleLowerCase("ru-RU").includes(query));
    });

    $("editorTitle").textContent = query
      ? "Результаты поиска"
      : sectionNames.get(state.section);

    $("fieldCount").textContent = fields.length + " пол.";

    editor.replaceChildren();
    editor.scrollTop = 0;

    if (!fields.length) {
      const empty = element("div", "empty");
      empty.append(
        icon("search"),
        element("strong", "", "Ничего не найдено"),
        element("p", "", "Измените поисковый запрос или выберите другой раздел.")
      );
      editor.append(empty);
      return;
    }

    if (!query && state.section === "metadata") {
      editor.append(element(
        "div",
        "field-hint",
        "Эти данные используются поисковыми системами, социальными сетями и средствами доступности. Они не всегда видны в предпросмотре."
      ));
    }

    if (!query && state.section === "contacts") {
      editor.append(element(
        "div",
        "field-hint",
        "Отображаемый текст и адрес назначения ссылки редактируются отдельно. Проверьте оба значения перед публикацией."
      ));
    }

    const groups = new Map();

    fields.forEach(field => {
      const key = query
        ? sectionNames.get(field.section) + " · " + field.group
        : field.group;

      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(field);
    });

    const fragment = document.createDocumentFragment();

    groups.forEach((groupFields, title) => {
      const group = element("section", "field-group");
      const heading = element("div", "group-heading");

      heading.append(
        element("h3", "", title),
        element("span", "", String(groupFields.length))
      );

      group.append(heading);

      groupFields.forEach(field => {
        const wrapper = element("div", "field");
        wrapper.id = "wrap-" + field.id;

        const row = element("div", "field-heading");
        const label = element("label", "", field.label);
        label.htmlFor = "input-" + field.id;

        const reset = element("button", "field-reset");
        reset.type = "button";
        reset.title = "Вернуть исходное значение";
        reset.setAttribute("aria-label", "Вернуть исходное значение");
        reset.append(icon("undo", true));

        reset.addEventListener("click", () => {
          updateField(field, field.original);
          syncInput(field);
          highlightPreview(field.id, true);
        });

        row.append(label, reset);

        const input = element(field.multiline ? "textarea" : "input");

        if (!field.multiline) input.type = "text";
        else input.rows = 2;

        input.id = "input-" + field.id;
        input.value = field.value;
        input.autocomplete = "off";
        input.spellcheck = field.type === "text";
        input.maxLength = field.multiline ? 15000 : 2500;
        input.dataset.field = field.id;

        input.addEventListener("input", () => {
          updateField(field, input.value, true);
          fitTextarea(input);
        });

        input.addEventListener("focus", () => {
          highlightPreview(field.id, true);
        });

        input.addEventListener("blur", () => {
          const last = state.undo[state.undo.length - 1];
          if (last) last.closed = true;
        });

        const note = element("p", "field-note");
        note.id = "note-" + field.id;
        input.setAttribute("aria-describedby", note.id);

        wrapper.append(row, input, note);
        group.append(wrapper);
      });

      fragment.append(group);
    });

    editor.append(fragment);

    fields.forEach(field => refreshFieldUI(field));

    requestAnimationFrame(() => {
      $$("textarea", editor).forEach(fitTextarea);
    });
  }

  function updateField(field, value, merge = false) {
    if (state.busy || field.value === value) return;

    const previous = field.value;
    const now = Date.now();
    const last = state.undo[state.undo.length - 1];

    if (
      merge &&
      last &&
      !last.closed &&
      last.id === field.id &&
      now - last.time < 1200
    ) {
      last.after = value;
      last.time = now;
    } else {
      state.undo.push({
        id: field.id,
        before: previous,
        after: value,
        time: now,
        closed: !merge
      });

      if (state.undo.length > 300) state.undo.shift();
    }

    state.redo = [];
    field.value = value;
    applyField(field);
    refreshFieldUI(field);
    updateInterface();
    scheduleDraft();
  }

  function syncInput(field) {
    const input = $("input-" + field.id);
    if (!input) return;

    input.value = field.value;
    fitTextarea(input);
    refreshFieldUI(field);
  }

  function performHistory(direction) {
    if (state.busy) return;

    const source = direction === "undo" ? state.undo : state.redo;
    const target = direction === "undo" ? state.redo : state.undo;
    const record = source.pop();

    if (!record) return;

    record.closed = true;
    target.push(record);

    const field = state.fieldMap.get(record.id);
    field.value = direction === "undo" ? record.before : record.after;

    applyField(field);

    if (!$("input-" + field.id)) {
      $("search").value = "";
      state.section = field.section;
      renderEditor();
    }

    syncInput(field);
    focusField(field.id, false);
    updateInterface();
    scheduleDraft();
  }

  function updateInterface() {
    const count = state.changes.size;
    const dirty = count > 0;
    const invalid = state.fields.some(field => state.changes.has(field.id) && validate(field));

    $("changeCount").textContent = count;
    $("changeCount").hidden = !dirty;

    $("publishButton").disabled = !state.ready || !dirty || invalid || state.busy;
    $("undoButton").disabled = !state.undo.length || state.busy;
    $("redoButton").disabled = !state.redo.length || state.busy;
    $("resetButton").disabled = !dirty || state.busy;
    $("downloadButton").disabled = !state.ready || state.busy || invalid;
    $("refreshButton").disabled = state.busy;

    if (state.ready && !state.busy) {
      if (invalid) {
        setStatus("Проверьте заполнение полей", "error");
      } else if (dirty) {
        setStatus("Есть неопубликованные изменения", "dirty");
      } else {
        setStatus("Актуальная версия GitHub", "ready");
      }

      if (!dirty) {
        $("saveStatus").textContent = "Изменений нет";
      } else if (!state.storageAvailable) {
        $("saveStatus").textContent = "Локальное сохранение недоступно";
      } else if (state.draftSaved) {
        $("saveStatus").textContent = "Черновик сохранён локально";
      } else {
        $("saveStatus").textContent = "Сохранение черновика…";
      }
    }

    renderNavigation();
  }

  function scheduleDraft() {
    state.draftSaved = false;
    clearTimeout(draftTimer);

    if (state.changes.size && state.storageAvailable) {
      $("saveStatus").textContent = "Сохранение черновика…";
    }

    draftTimer = setTimeout(saveDraft, 400);
  }

  function saveDraft() {
    if (!state.config || !state.ready) return;

    clearTimeout(draftTimer);

    try {
      if (!state.changes.size) {
        if (!state.draft) localStorage.removeItem(draftKey());
        state.draftSaved = false;
      } else {
        const changes = {};

        state.changes.forEach((value, id) => {
          const field = state.fieldMap.get(id);

          changes[id] = {
            value,
            original: field.original
          };
        });

        localStorage.setItem(draftKey(), JSON.stringify({
          version: 1,
          sha: state.sha,
          timestamp: Date.now(),
          changes
        }));

        state.draftSaved = true;
        state.draft = null;
        $("draftBanner").hidden = true;
      }

      state.storageAvailable = true;
    } catch {
      state.storageAvailable = false;
    }

    updateInterface();
  }

  function loadDraft() {
    $("draftBanner").hidden = true;
    state.draft = null;

    try {
      const stored = localStorage.getItem(draftKey());
      if (!stored) return;

      const draft = JSON.parse(stored);

      if (
        draft.version !== 1 ||
        !draft.changes ||
        typeof draft.changes !== "object" ||
        !Object.keys(draft.changes).length
      ) return;

      const compatible = Object.entries(draft.changes).every(([id, record]) => {
        const field = state.fieldMap.get(id);

        return (
          field &&
          record &&
          typeof record.value === "string" &&
          record.value.length <= 15000 &&
          field.original === record.original
        );
      });

      state.draft = draft;

      $("draftBanner").hidden = false;
      $("draftTitle").textContent = compatible
        ? "Найден сохранённый черновик"
        : "Черновик от другой версии";

      const date = new Date(draft.timestamp).toLocaleString("ru-RU", {
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit"
      });

      $("draftDescription").textContent = compatible
        ? `${date} · ${Object.keys(draft.changes).length} изм.`
        : "Исходный файл изменился. Автоматическое восстановление отключено во избежание конфликтов.";

      $("restoreDraft").hidden = !compatible;

    } catch {
      state.storageAvailable = false;
    }
  }

  function restoreDraft() {
    if (!state.draft || state.busy) return;

    const entries = Object.entries(state.draft.changes);

    for (const [id, record] of entries) {
      const field = state.fieldMap.get(id);

      if (!field || field.original !== record.original) {
        toast("Черновик несовместим с текущей версией.", "error");
        return;
      }
    }

    entries.forEach(([id, record]) => {
      const field = state.fieldMap.get(id);
      field.value = record.value;
      applyField(field);
    });

    state.draft = null;
    state.draftSaved = true;
    $("draftBanner").hidden = true;

    renderEditor();
    updateInterface();
    toast("Черновик восстановлен.");
  }

  function discardDraft() {
    try {
      localStorage.removeItem(draftKey());
    } catch {}

    state.draft = null;
    $("draftBanner").hidden = true;
  }

  function resetAll() {
    state.fields.forEach(field => {
      field.value = field.original;
      applyField(field);
    });

    state.changes.clear();
    state.undo = [];
    state.redo = [];
    state.draftSaved = false;

    clearTimeout(draftTimer);
    discardDraft();
    renderEditor();
    updateInterface();

    toast("Восстановлена версия из GitHub.");
  }

  function safePreviewDocument() {
    const copy = state.document.cloneNode(true);
    const nodes = textNodes(copy);

    nodes.forEach((node, index) => {
      const wrapper = copy.createElement("span");
      wrapper.setAttribute("data-studio-id", "text-" + index);
      wrapper.textContent = node.nodeValue;
      node.replaceWith(wrapper);
    });

    $$(
      'script, iframe, frame, frameset, object, embed, base, form, input, textarea, select, video, audio, source, track, portal, link[rel="icon"], meta[http-equiv], template, noscript',
      copy
    ).forEach(node => node.remove());

    $$("link", copy).forEach(link => {
      const href = link.getAttribute("href") || "";

      if (!href.startsWith("https://fonts.googleapis.com/")) link.remove();
    });

    $$("*", copy).forEach(node => {
      Array.from(node.attributes).forEach(attr => {
        const name = attr.name.toLowerCase();

        if (
          name.startsWith("on") ||
          ["src", "srcset", "srcdoc", "action", "formaction", "poster", "ping", "target", "download"].includes(name)
        ) {
          node.removeAttribute(attr.name);
        }

        if (name === "href" || name === "xlink:href") {
          const value = attr.value;

          const localIcon =
            node.localName === "use" &&
            /^#[A-Za-z0-9_-]+$/.test(value);

          const font =
            node.localName === "link" &&
            value.startsWith("https://fonts.googleapis.com/");

          if (!localIcon && !font) node.removeAttribute(attr.name);
        }
      });
    });

    const policy = copy.createElement("meta");
    policy.setAttribute("http-equiv", "Content-Security-Policy");
    policy.content = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';";

    copy.head.prepend(policy);

    const styles = copy.createElement("style");

    styles.textContent = `
      html { scroll-behavior: smooth; }
      *, *::before, *::after {
        animation: none !important;
      }
      .reveal-pending,
      .reveal-visible {
        opacity: 1 !important;
        transform: none !important;
      }
      [data-studio-id] {
        cursor: text !important;
        transition: background .15s ease, box-shadow .15s ease;
        border-radius: 4px;
      }
      [data-studio-id]:hover {
        background: rgba(90, 150, 255, .15) !important;
        box-shadow: 0 0 0 3px rgba(90, 150, 255, .13);
      }
      [data-studio-id].studio-highlight {
        background: rgba(93, 156, 255, .24) !important;
        box-shadow: 0 0 0 4px rgba(84, 143, 240, .18);
      }
      [data-studio-id]:empty::after {
        content: " ";
      }
      .hero-role [data-studio-id],
      .metric-value > [data-studio-id],
      .footer-name [data-studio-id] {
        color: inherit;
        font-weight: inherit;
      }
      .metric-value > span[data-studio-id] {
        color: inherit !important;
        font-weight: inherit !important;
      }
      .metric-value > span:not([data-studio-id]) {
        color: #a9caff;
      }
      body { pointer-events: auto; }
      .button, a, button { cursor: default !important; }
      .hero-art { pointer-events: none !important; }
      @media (prefers-reduced-motion: reduce) {
        html { scroll-behavior: auto; }
      }
    `;

    copy.head.append(styles);

    return "<!DOCTYPE html>\n" + copy.documentElement.outerHTML;
  }

  function renderPreview() {
    const frame = $("previewFrame");
    const generation = ++previewGeneration;

    state.previewNodes.clear();
    state.previewDocument = null;

    frame.onload = () => {
      if (generation !== previewGeneration) return;

      const doc = frame.contentDocument;
      if (!doc) return;

      state.previewDocument = doc;
      state.previewNodes.clear();

      $$("[data-studio-id]", doc).forEach(node => {
        const id = node.getAttribute("data-studio-id");
        state.previewNodes.set(id, node);

        const field = state.fieldMap.get(id);

        if (field) node.textContent = field.node.nodeValue;
      });

      doc.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        const target = event.target.closest?.("[data-studio-id]");

        if (!target) return;

        const id = target.getAttribute("data-studio-id");

        if ($("previewPanel").classList.contains("expanded")) {
          toggleExpanded();
        }

        focusField(id, true);
      }, true);

      doc.addEventListener("submit", event => event.preventDefault(), true);

      fitPreview();
    };

    frame.srcdoc = safePreviewDocument();
    fitPreview();
  }

  function fitPreview() {
    const stage = $("previewStage");
    const device = $("previewDevice");

    const availableWidth = stage.clientWidth - 28;
    const availableHeight = stage.clientHeight - 28;

    if (availableWidth < 50 || availableHeight < 50) return;

    const width = state.width;
    const scale = Math.min(availableWidth / width, 1);
    const height = Math.floor(availableHeight / scale);

    device.style.width = width + "px";
    device.style.height = height + "px";
    device.style.marginLeft = -(width * scale / 2) + "px";
    device.style.transform = `scale(${scale})`;
    device.style.borderRadius = (width < 500 ? 27 : 20) + "px";

    $("previewScale").textContent = `${width} px · ${Math.round(scale * 100)}%`;
  }

  function highlightPreview(id, scroll) {
    clearTimeout(highlightTimer);

    if (state.highlighted) {
      state.highlighted.classList.remove("studio-highlight");
    }

    const node = state.previewNodes.get(id);
    if (!node) return;

    state.highlighted = node;
    node.classList.add("studio-highlight");

    if (scroll && state.previewDocument) {
      const rect = node.getBoundingClientRect();
      const height = state.previewDocument.documentElement.clientHeight;

      if (rect.top < 130 || rect.bottom > height - 90) {
        node.scrollIntoView({
          behavior: "smooth",
          block: "center",
          inline: "nearest"
        });
      }
    }

    highlightTimer = setTimeout(() => {
      node.classList.remove("studio-highlight");
    }, 2600);
  }

  function scrollPreviewToSection(section) {
    const selectors = {
      hero: ".hero",
      metrics: ".metrics",
      profile: "#profile",
      experience: "#experience",
      skills: "#skills",
      languages: "#languages",
      education: "#education",
      international: ".international",
      contacts: "#contacts",
      navigation: ".topbar"
    };

    if (!state.previewDocument || !selectors[section]) return;

    const node = state.previewDocument.querySelector(selectors[section]);

    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function focusField(id, fromPreview = true) {
    const field = state.fieldMap.get(id);
    if (!field) return;

    if (fromPreview) setMobileView(false);

    if (field.section !== state.section || $("search").value || !$("input-" + id)) {
      state.section = field.section;
      $("search").value = "";
      renderNavigation();
      renderEditor();
    }

    requestAnimationFrame(() => {
      const input = $("input-" + id);
      const wrapper = $("wrap-" + id);

      if (!input || !wrapper) return;

      wrapper.scrollIntoView({ block: "center", behavior: "smooth" });
      input.focus({ preventScroll: true });

      wrapper.classList.remove("flash");
      requestAnimationFrame(() => wrapper.classList.add("flash"));

      highlightPreview(id, !fromPreview);
    });
  }

  function setMobileView(preview) {
    document.body.classList.toggle("view-preview", preview);
    $("showEditor").classList.toggle("selected", !preview);
    $("showPreview").classList.toggle("selected", preview);

    requestAnimationFrame(() => {
      fitPreview();

      if (!preview) {
        $$("textarea", $("editorBody")).forEach(fitTextarea);
      }
    });
  }

  function toggleExpanded() {
    $("previewPanel").classList.toggle("expanded");
    $("expandPreview").setAttribute(
      "aria-label",
      $("previewPanel").classList.contains("expanded")
        ? "Свернуть предпросмотр"
        : "Развернуть предпросмотр"
    );

    requestAnimationFrame(fitPreview);
  }

  function openMenu() {
    $("sidebar").classList.add("open");
    $("mobileOverlay").hidden = false;
  }

  function closeMenu() {
    $("sidebar").classList.remove("open");
    $("mobileOverlay").hidden = true;
  }

  function ask(title, description, action, callback) {
    $("confirmTitle").textContent = title;
    $("confirmText").textContent = description;
    $("confirmAction").textContent = action;
    state.confirmCallback = callback;
    $("confirmDialog").showModal();
  }

  function publishDialog() {
    if (!state.ready || !state.changes.size || state.busy) return;

    const invalid = state.fields.find(field => state.changes.has(field.id) && validate(field));

    if (invalid) {
      focusField(invalid.id);
      toast(validate(invalid), "error");
      return;
    }

    saveDraft();

    $("publishRepo").textContent =
      state.config.owner + "/" + state.config.repository;

    $("publishCount").textContent = String(state.changes.size);
    $("githubToken").value = "";
    $("publishError").hidden = true;
    $("confirmPublish").disabled = false;
    $("publishDialog").showModal();

    requestAnimationFrame(() => $("githubToken").focus());
  }

  async function publish() {
    if (state.busy || !state.ready || !state.changes.size) return;

    const tokenInput = $("githubToken");
    let token = tokenInput.value.trim();
    const message = $("commitMessage").value.trim();

    $("publishError").hidden = true;

    if (!/^(?:github_pat|ghp|gho|ghu|ghs)_[A-Za-z0-9_]{10,}$/.test(token)) {
      $("publishError").textContent = "Введите действующий GitHub Personal Access Token.";
      $("publishError").hidden = false;
      tokenInput.focus();
      return;
    }

    if (!message) {
      $("publishError").textContent = "Укажите описание изменений.";
      $("publishError").hidden = false;
      $("commitMessage").focus();
      return;
    }

    const invalid = state.fields.some(field => state.changes.has(field.id) && validate(field));

    if (invalid) {
      $("publishError").textContent = "Внесённые изменения содержат некорректные значения.";
      $("publishError").hidden = false;
      return;
    }

    tokenInput.value = "";

    const html = serializedDocument();
    const content = encodeBase64(html);
    const button = $("confirmPublish");

    state.busy = true;

    $("publishDialog").querySelectorAll("button").forEach(node => node.disabled = true);
    button.querySelector("span").textContent = "Публикация…";

    setStatus("Публикация в GitHub", "busy");
    updateInterface();

    try {
      const response = await fetch(apiURL(), {
        method: "PUT",
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        headers: {
          ...gitHeaders(),
          "Authorization": "Bearer " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message,
          content,
          sha: state.sha,
          branch: state.config.branch
        })
      });

      token = "";

      if (!response.ok) throw new Error(errorMessage(response));

      const result = await response.json();

      if (!result.content?.sha) {
        throw new Error("GitHub не вернул новую версию файла. Проверьте историю коммитов.");
      }

      state.sha = result.content.sha;
      state.draftSaved = false;

      clearTimeout(draftTimer);
      discardDraft();

      const updated = new DOMParser().parseFromString(html, "text/html");
      state.document = updated;

      buildFields(updated);

      $("publishDialog").close();
      $("search").value = "";

      renderEditor();
      renderPreview();

      toast("Изменения сохранены в GitHub. Сайт обновится после сборки GitHub Pages.", "success", 7000);

    } catch (error) {
      $("publishError").textContent =
        error instanceof TypeError
          ? "Не удалось связаться с GitHub. Проверьте соединение и историю коммитов перед повторной попыткой."
          : error.message;

      $("publishError").hidden = false;

    } finally {
      token = "";
      tokenInput.value = "";

      state.busy = false;

      $("publishDialog").querySelectorAll("button").forEach(node => node.disabled = false);
      button.querySelector("span").textContent = "Опубликовать";

      updateInterface();
    }
  }

  function downloadHTML() {
    if (!state.ready || state.busy) return;

    const html = serializedDocument();
    const file = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");

    link.href = url;
    link.download = "index.html";

    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 5000);

    closeMenu();
    toast("Файл index.html подготовлен для скачивания.");
  }

  async function loadConfig() {
    const response = await fetch("./config.json", {
      cache: "no-store",
      credentials: "omit"
    });

    if (!response.ok) throw new Error("Не удалось загрузить настройки панели.");

    const config = await response.json();

    if (
      !/^[A-Za-z0-9_.-]+$/.test(config.owner) ||
      !/^[A-Za-z0-9_.-]+$/.test(config.repository) ||
      typeof config.branch !== "string" ||
      !config.branch ||
      config.file !== "index.html"
    ) {
      throw new Error("Ошибка конфигурации CV Studio.");
    }

    state.config = config;

    $("projectName").textContent = config.repository;
    $("branchName").textContent = config.branch;
    $("helpRepo").textContent = config.owner + "/" + config.repository;

    $("historyLink").href =
      "https://github.com/" +
      encodeURIComponent(config.owner) + "/" +
      encodeURIComponent(config.repository) +
      "/commits/" +
      config.branch.split("/").map(encodeURIComponent).join("/") +
      "/index.html";
  }

  function loadingView() {
    const box = element("div", "loading");

    box.append(
      element("div", "spinner"),
      element("strong", "", "Загружаем резюме"),
      element("p", "", "Получаем актуальную версию из GitHub.")
    );

    $("editorBody").replaceChildren(box);
  }

  function failureView(error) {
    const box = element("div", "empty");
    const button = element("button", "button secondary", "Повторить");

    button.type = "button";
    button.addEventListener("click", loadDocument);

    box.append(
      icon("info"),
      element("strong", "", "Не удалось загрузить резюме"),
      element("p", "", error instanceof TypeError
        ? "Проверьте подключение к интернету и доступность GitHub API."
        : error.message),
      button
    );

    $("editorBody").replaceChildren(box);
  }

  async function loadDocument() {
    if (state.busy) return;

    state.busy = true;
    state.ready = false;
    state.previewNodes.clear();

    $("draftBanner").hidden = true;
    $("search").value = "";
    $("saveStatus").textContent = "Загрузка из GitHub";
    $("fieldCount").textContent = "—";

    loadingView();
    setStatus("Загрузка документа", "busy");
    updateInterface();

    try {
      if (!state.config) await loadConfig();

      const url = new URL(apiURL());
      url.searchParams.set("ref", state.config.branch);

      const response = await fetch(url.href, {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        headers: gitHeaders()
      });

      if (!response.ok) throw new Error(errorMessage(response));

      const file = await response.json();

      if (file.encoding !== "base64" || !file.content || !file.sha) {
        throw new Error("GitHub вернул неподдерживаемый формат файла.");
      }

      const html = decodeBase64(file.content);
      const doc = new DOMParser().parseFromString(html, "text/html");

      if (!doc.querySelector(".hero") || !doc.querySelector("#experience")) {
        throw new Error("Структура резюме не соответствует шаблону CV Studio.");
      }

      state.document = doc;
      state.sha = file.sha;

      buildFields(doc);

      if (!state.fields.length) {
        throw new Error("В документе нет доступных для редактирования полей.");
      }

      state.ready = true;
      state.draftSaved = false;

      renderNavigation();
      renderEditor();
      renderPreview();
      loadDraft();

    } catch (error) {
      state.ready = false;
      setStatus("Ошибка загрузки", "error");
      $("saveStatus").textContent = "Данные недоступны";
      failureView(error);

    } finally {
      state.busy = false;
      updateInterface();
    }
  }

  function refreshDocument() {
    closeMenu();

    if (state.changes.size) {
      ask(
        "Обновить данные?",
        "Редактор загрузит актуальную версию из GitHub. Текущие неопубликованные изменения останутся в локальном черновике.",
        "Обновить",
        () => {
          saveDraft();
          loadDocument();
        }
      );
    } else {
      loadDocument();
    }
  }

  $("search").addEventListener("input", renderEditor);

  $("undoButton").addEventListener("click", () => performHistory("undo"));
  $("redoButton").addEventListener("click", () => performHistory("redo"));

  $("publishButton").addEventListener("click", publishDialog);
  $("confirmPublish").addEventListener("click", publish);

  $("githubToken").addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      publish();
    }
  });

  $("publishDialog").addEventListener("close", () => {
    $("githubToken").value = "";
    $("publishError").hidden = true;
  });

  $("publishDialog").addEventListener("cancel", event => {
    if (state.busy) event.preventDefault();
  });

  $("helpButton").addEventListener("click", () => {
    closeMenu();
    $("helpDialog").showModal();
  });

  $("resetButton").addEventListener("click", () => {
    ask(
      "Сбросить изменения?",
      "Все неопубликованные изменения и локальный черновик будут удалены. Опубликованная версия сайта останется без изменений.",
      "Сбросить",
      resetAll
    );
  });

  $("confirmAction").addEventListener("click", () => {
    const callback = state.confirmCallback;
    $("confirmDialog").close();
    state.confirmCallback = null;
    if (callback) callback();
  });

  $$("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.close === "publishDialog" && state.busy) return;
      $(button.dataset.close).close();
    });
  });

  $("restoreDraft").addEventListener("click", restoreDraft);

  $("discardDraft").addEventListener("click", () => {
    ask(
      "Удалить черновик?",
      "Локальная копия неопубликованных изменений будет удалена.",
      "Удалить",
      discardDraft
    );
  });

  $("downloadButton").addEventListener("click", downloadHTML);
  $("refreshButton").addEventListener("click", refreshDocument);

  $("menuButton").addEventListener("click", openMenu);
  $("closeMenu").addEventListener("click", closeMenu);
  $("mobileOverlay").addEventListener("click", closeMenu);

  $("showEditor").addEventListener("click", () => setMobileView(false));
  $("showPreview").addEventListener("click", () => setMobileView(true));

  $("expandPreview").addEventListener("click", toggleExpanded);

  $$("[data-width]").forEach(button => {
    button.addEventListener("click", () => {
      state.width = Number(button.dataset.width);

      $$("[data-width]").forEach(item => {
        const active = item === button;
        item.classList.toggle("selected", active);
        item.setAttribute("aria-pressed", String(active));
      });

      fitPreview();
    });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeMenu();

      if ($("previewPanel").classList.contains("expanded")) {
        toggleExpanded();
      }
    }

    if (document.querySelector("dialog[open]")) return;

    if (!(event.ctrlKey || event.metaKey)) return;

    const code = event.code;

    if (code === "KeyS") {
      event.preventDefault();

      if (!$("publishButton").disabled) publishDialog();
    }

    if (code === "KeyK") {
      event.preventDefault();
      setMobileView(false);
      $("search").focus();
      $("search").select();
    }

    if (code === "KeyZ" && event.target !== $("search")) {
      event.preventDefault();
      performHistory(event.shiftKey ? "redo" : "undo");
    }

    if (code === "KeyY" && event.target !== $("search")) {
      event.preventDefault();
      performHistory("redo");
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && state.ready && state.changes.size) {
      saveDraft();
    }
  });

  window.addEventListener("pagehide", () => {
    $("githubToken").value = "";

    if (state.ready && state.changes.size) saveDraft();
  });

  window.addEventListener("beforeunload", event => {
    if (state.busy && state.ready) {
      event.preventDefault();
      event.returnValue = "";
      return;
    }

    if (state.changes.size && !state.draftSaved) {
      saveDraft();

      if (!state.draftSaved) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
  });

  window.addEventListener("resize", fitPreview);

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(fitPreview);
    observer.observe($("previewStage"));
  }

  if (window.innerWidth < 800) {
    state.width = 390;

    $$("[data-width]").forEach(button => {
      const selected = Number(button.dataset.width) === 390;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  renderNavigation();
  loadDocument();
})();
