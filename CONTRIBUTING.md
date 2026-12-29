# Contributing

Issues and pull requests are welcome. For a large change, please open an issue first.

## Set up

You need Node 22 or later.

```sh
git clone https://github.com/17-doha/sidenote.git
cd sidenote
npm install
npx playwright install chromium
```

Load the `extension` folder in `chrome://extensions` with **Load unpacked**. After a change, click the reload icon on Sidenote's card there.

## Check your change

| Command            | Does                                                                          |
| ------------------ | ----------------------------------------------------------------------------- |
| `npm run check`    | Lint, formatting and unit tests                                               |
| `npm run test:e2e` | Runs the real extension in Chromium with a fake lesson, microphone and Gemini |
| `npm run format`   | Fixes formatting                                                              |

The tests don't need an API key and never call Gemini. If you change a prompt or schema, also try it on a real lesson.

## Guidelines

- Keep the extension free of runtime dependencies and build steps.
- Put logic that doesn't need the browser in its own module with a unit test, as in `session-notes.js`.
- Say so clearly in the pull request if a change sends more data to Gemini or needs a new permission.

## Reporting a bug

Include your Chrome version, the site, and what the panel's status line said. Never post your API key.
