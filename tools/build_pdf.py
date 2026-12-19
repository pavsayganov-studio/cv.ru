#!/usr/bin/env python3

from pathlib import Path

import json
import os
import shutil
import subprocess
import tempfile


PAGES = {
    "index.html": "Pavel-Sayganov-CV-RU.pdf",
    "en.html": "Pavel-Sayganov-CV-EN.pdf",
    "pt-BR.html": "Pavel-Sayganov-CV-PT-BR.pdf",
}


NODE = r"""
const fs = require("fs");
const path = require("path");

const { chromium } = require("playwright-core");

const chromiumPackage = require("@sparticuz/chromium");

const chromiumBinary =
    chromiumPackage.default || chromiumPackage;

const input = JSON.parse(
    fs.readFileSync(0, "utf8")
);

const root = path.resolve(input.root);

const output = path.resolve(input.output);

const mime = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".webp": "image/webp",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".json": "application/json"
};


function createFonts() {

    const directory = path.join(
        __dirname,
        "node_modules",
        "@fontsource",
        "inter",
        "files"
    );

    const blocks = [];

    for (const weight of [
        400,
        500,
        600,
        700,
        800
    ]) {

        for (const subset of [
            "latin",
            "latin-ext",
            "cyrillic",
            "cyrillic-ext"
        ]) {

            const filename = path.join(
                directory,
                `inter-${subset}-${weight}-normal.woff2`
            );

            if (!fs.existsSync(filename)) {
                continue;
            }

            const ranges = {
                "latin":
                    "U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+FEFF,U+FFFD",
                "latin-ext":
                    "U+0100-024F,U+1E00-1EFF,U+2C60-2C7F",
                "cyrillic":
                    "U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116",
                "cyrillic-ext":
                    "U+0460-052F,U+1C80-1C8F,U+2DE0-2DFF,U+A640-A69F"
            };

            const data = fs.readFileSync(
                filename
            ).toString("base64");

            blocks.push(`
                @font-face {
                    font-family: "CV Print Inter";
                    font-style: normal;
                    font-weight: ${weight};
                    font-display: block;
                    unicode-range: ${ranges[subset]};
                    src: url(data:font/woff2;base64,${data})
                         format("woff2");
                }
            `);
        }
    }

    if (blocks.length < 10) {
        throw new Error(
            "Inter font files are missing"
        );
    }

    return blocks.join("\n");
}


async function run() {

    const browser = await chromium.launch({
        executablePath:
            await chromiumBinary.executablePath(),

        args: chromiumBinary.args,

        headless: true,

        timeout: 90000
    });

    const results = [];

    try {

        const context = await browser.newContext({

            viewport: {
                width: 1440,
                height: 1100
            },

            deviceScaleFactor: 1,

            reducedMotion: "reduce",

            serviceWorkers: "block"
        });

        await context.route("**/*", async route => {

            const url = new URL(
                route.request().url()
            );

            if (url.hostname !== "cv.local") {
                await route.abort();
                return;
            }

            let relative;

            try {

                relative = decodeURIComponent(
                    url.pathname
                ).replace(/^\/+/, "");

            } catch {

                await route.abort();
                return;
            }

            const file = path.resolve(
                root,
                relative || "index.html"
            );

            if (
                !file.startsWith(root + path.sep) ||
                !fs.existsSync(file) ||
                !fs.statSync(file).isFile()
            ) {

                await route.fulfill({
                    status: 404,
                    body: ""
                });

                return;
            }

            await route.fulfill({

                status: 200,

                contentType:
                    mime[path.extname(file).toLowerCase()]
                    || "application/octet-stream",

                body: fs.readFileSync(file)
            });

        });

        const fontCSS = createFonts();

        for (const [filename, pdfName] of
            Object.entries(input.pages)) {

            const page = await context.newPage();

            await page.goto(
                "https://cv.local/" + filename,
                {
                    waitUntil: "load",
                    timeout: 45000
                }
            );

            await page.addStyleTag({
                content: fontCSS + `

                    @media print {

                        html,
                        body,
                        body * {
                            font-family:
                                "CV Print Inter",
                                Arial,
                                sans-serif !important;

                            animation: none !important;

                            transition: none !important;
                        }

                        .reveal-pending,
                        .reveal-visible {
                            opacity: 1 !important;
                            visibility: visible !important;
                            transform: none !important;
                        }

                        .topbar,
                        .hero-actions,
                        .cv-pdf-download,
                        .cv-executive-portrait,
                        .cv-portrait,
                        .ng-optics,
                        .back-top {
                            display: none !important;
                        }

                        html,
                        body {
                            scroll-behavior: auto !important;
                        }

                        a {
                            text-decoration: none;
                        }

                    }

                `
            });

            const screenCheck = await page.evaluate(() => {

                const hero = document.querySelector(
                    ".hero .cv-pdf-download"
                );

                const old = document.querySelector(
                    ".topbar #print-resume"
                );

                const heroRect =
                    hero && hero.getBoundingClientRect();

                return {

                    hero: Boolean(hero),

                    heroWidth:
                        heroRect ? heroRect.width : 0,

                    heroHeight:
                        heroRect ? heroRect.height : 0,

                    oldHidden:
                        !old ||
                        getComputedStyle(old).display === "none",

                    jobs:
                        document.querySelectorAll(".job").length,

                    languages:
                        document.querySelectorAll(".language").length,

                    title: document.title,

                    href:
                        hero ? hero.getAttribute("href") : null,

                    download:
                        hero ? hero.getAttribute("download") : null
                };

            });

            if (
                !screenCheck.hero ||
                screenCheck.heroWidth < 40 ||
                screenCheck.heroHeight < 30 ||
                !screenCheck.oldHidden
            ) {

                throw new Error(
                    filename +
                    ": PDF button layout check failed"
                );
            }

            if (
                screenCheck.jobs !== 4 ||
                screenCheck.languages !== 4
            ) {

                throw new Error(
                    filename +
                    ": unexpected resume structure"
                );
            }

            if (
                screenCheck.download !== pdfName ||
                !screenCheck.href ||
                !screenCheck.href.includes(pdfName)
            ) {

                throw new Error(
                    filename +
                    ": unexpected download link"
                );
            }

            for (const width of [390, 320]) {

                await page.setViewportSize({
                    width,
                    height: 844
                });

                await page.waitForTimeout(80);

                const mobile = await page.evaluate(() => {

                    const button = document.querySelector(
                        ".hero .cv-pdf-download"
                    );

                    const rect =
                        button.getBoundingClientRect();

                    return {
                        left: rect.left,
                        right: rect.right,
                        width: rect.width,
                        height: rect.height,
                        viewport: innerWidth
                    };

                });

                if (
                    mobile.width < 40 ||
                    mobile.height < 40 ||
                    mobile.left < -1 ||
                    mobile.right > mobile.viewport + 1
                ) {

                    throw new Error(
                        filename +
                        ": mobile PDF button layout failed at " +
                        width + "px"
                    );
                }

            }

            await page.setViewportSize({
                width: 1440,
                height: 1100
            });

            await page.emulateMedia({
                media: "print"
            });

            await page.evaluate(async () => {

                const sample =
                    "Павел Сайганов Pavel Sayganov " +
                    "Experiência Gestão Português";

                for (const weight of [
                    400,
                    500,
                    600,
                    700,
                    800
                ]) {

                    await document.fonts.load(
                        `${weight} 16px "CV Print Inter"`,
                        sample
                    );

                }

                await document.fonts.ready;

                document.querySelectorAll(
                    ".reveal-pending"
                ).forEach(element => {

                    element.classList.remove(
                        "reveal-pending"
                    );

                    element.classList.add(
                        "reveal-visible"
                    );

                });

            });

            const printCheck = await page.evaluate(() => {

                const jobs = [
                    ...document.querySelectorAll(".job")
                ];

                const button = document.querySelector(
                    ".cv-pdf-download"
                );

                const name = document.querySelector(
                    "#resume-name"
                );

                return {

                    visibleJobs: jobs.filter(job => {
                        const style = getComputedStyle(job);

                        return (
                            style.display !== "none" &&
                            style.visibility !== "hidden" &&
                            job.getBoundingClientRect().height > 0
                        );
                    }).length,

                    buttonHidden:
                        getComputedStyle(button).display === "none",

                    name:
                        name ? name.textContent.trim() : "",

                    fontReady:
                        document.fonts.check(
                            '400 16px "CV Print Inter"',
                            "Павел Sayganov"
                        ),

                    textLength:
                        document.body.innerText.length
                };

            });

            if (
                printCheck.visibleJobs !== 4 ||
                !printCheck.buttonHidden ||
                !printCheck.name ||
                !printCheck.fontReady ||
                printCheck.textLength < 1500
            ) {

                throw new Error(
                    filename +
                    ": print content verification failed: " +
                    JSON.stringify(printCheck)
                );
            }

            const data = await page.pdf({

                format: "A4",

                printBackground: true,

                preferCSSPageSize: true,

                displayHeaderFooter: false,

                tagged: true,

                outline: true,

                scale: 1
            });

            if (
                data.length < 15000 ||
                data.subarray(0,5).toString() !== "%PDF-"
            ) {

                throw new Error(
                    filename + ": invalid PDF"
                );
            }

            fs.writeFileSync(
                path.join(output, pdfName),
                data
            );

            results.push({
                filename,
                pdfName,
                size: data.length,
                name: printCheck.name,
                textLength: printCheck.textLength,
                jobs: printCheck.visibleJobs
            });

            await page.close();

        }

    } finally {

        await browser.close();

    }

    process.stdout.write(
        JSON.stringify(results)
    );
}

run().catch(error => {
    console.error(error.stack || error);
    process.exit(1);
});
"""


def run_command(args, cwd, stdin=None, timeout=300):

    result = subprocess.run(
        args,
        cwd=cwd,
        input=stdin,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
    )

    if result.returncode != 0:
        raise RuntimeError(
            result.stderr.strip()
            or result.stdout.strip()
            or f"Command failed: {args[0]}"
        )

    return result.stdout.strip()


def generate(root, output):

    root = Path(root).resolve()

    output = Path(output).resolve()

    output.mkdir(
        parents=True,
        exist_ok=True,
    )

    for executable in ("node", "npm"):

        if not shutil.which(executable):
            raise RuntimeError(
                f"Не найден {executable}"
            )

    with tempfile.TemporaryDirectory(
        prefix="cv-pdf-browser-"
    ) as temp_name:

        temp = Path(temp_name)

        package = {
            "name": "cv-pdf-builder",
            "version": "1.0.0",
            "private": True,
        }

        (temp / "package.json").write_text(
            json.dumps(package),
            encoding="utf-8",
        )

        print(
            "📦 Подготовка Chromium и шрифтов Inter…",
            flush=True,
        )

        run_command(
            [
                "npm",
                "install",
                "--ignore-scripts",
                "--no-fund",
                "--no-audit",
                "--no-save",
                "--package-lock=false",
                "--loglevel=error",
                "playwright-core@1.50.1",
                "@sparticuz/chromium@133.0.0",
                "@fontsource/inter@5.2.5",
            ],
            cwd=temp,
            timeout=420,
        )

        script = temp / "generate.cjs"

        script.write_text(
            NODE,
            encoding="utf-8",
        )

        print(
            "🖨️ Формирование PDF-документов…",
            flush=True,
        )

        result = run_command(
            [
                "node",
                str(script),
            ],
            cwd=temp,
            stdin=json.dumps(
                {
                    "root": str(root),
                    "output": str(output),
                    "pages": PAGES,
                }
            ),
            timeout=300,
        )

        documents = json.loads(result)

        if len(documents) != len(PAGES):
            raise RuntimeError(
                "Сформированы не все документы."
            )

        for item in documents:

            pdf = output / item["pdfName"]

            data = pdf.read_bytes()

            if not data.startswith(b"%PDF-"):
                raise RuntimeError(
                    f"Некорректный PDF: {pdf.name}"
                )

            if b"%%EOF" not in data[-2048:]:
                raise RuntimeError(
                    f"Повреждённый PDF: {pdf.name}"
                )

            print(
                f"✓ {item['pdfName']} — "
                f"{item['size'] / 1024:.1f} KB",
                flush=True,
            )

        return documents


def main():

    root = Path(__file__).resolve().parents[1]

    for filename in PAGES:

        if not (root / filename).is_file():
            raise RuntimeError(
                f"Не найден {filename}."
            )

    with tempfile.TemporaryDirectory(
        prefix="cv-pdf-output-"
    ) as temp_name:

        output = Path(temp_name)

        generate(root, output)

        downloads = root / "downloads"

        downloads.mkdir(
            parents=True,
            exist_ok=True,
        )

        for pdf_name in PAGES.values():

            target = downloads / pdf_name

            temporary = target.with_suffix(
                ".pdf.tmp"
            )

            temporary.write_bytes(
                (output / pdf_name).read_bytes()
            )

            os.replace(
                temporary,
                target,
            )

    print("")
    print("✅ Все PDF обновлены.")
    print("")
    print("Для публикации:")
    print("git add downloads/")
    print('git commit -m "Update multilingual PDF resumes"')
    print("git push origin main")


if __name__ == "__main__":
    main()
