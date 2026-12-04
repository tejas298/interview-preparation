# InterviewPrep Hub

A static interview-preparation website (Java, Spring Boot, Angular, React, Microservices, Kafka, AWS) with theory Q&As, coding Q&As and diagrams. Visual theme modelled on saniket.com (Outfit font, slate palette, sky-blue accent, glass header, dark mode).

## Structure

| Path | Purpose |
|---|---|
| `content/*.md` | One file per topic; each `# Heading` is a question |
| `content/topics.json` | Topic list, colours, descriptions |
| `assets/` | CSS, JS, favicon (copied to `docs/assets`) |
| `tools/build.js` | Zero-dependency static site generator |
| `tools/diagrams.js` | SVG diagrams, referenced from Markdown |
| `docs/` | **Generated site** – deploy this folder |

## Build

```bash
SITE_URL=https://<user>.github.io/interview-preparation node tools/build.js
npx serve docs      # or: python3 -m http.server -d docs
```

## Adding a question

Append to `content/<topic>.md`:

```
# Your question title
@ theory | Intermediate | One-line summary shown on cards and in search
## Heading
Answer with **markdown**, tables, ```code fences```, and diagrams:
![Caption](diagram:hashmap)
```

`@ type | level | summary` – type is `theory` or `coding`; level is Beginner/Intermediate/Advanced. Add new diagrams in `tools/diagrams.js`.

## Before going live

- Set `contactEmail` (and optionally `formEndpoint`, e.g. Formspree) in `tools/build.js`.
- Set `SITE_URL` when building (sitemap + canonical URLs).
- Deploy `docs/` via GitHub Pages (Settings → Pages → main branch `/docs`), Netlify or any static host.
