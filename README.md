# Sidenote

[![CI](https://github.com/17-doha/sidenote/actions/workflows/ci.yml/badge.svg)](https://github.com/17-doha/sidenote/actions/workflows/ci.yml)

**Study notes from what you highlight and say, for one browser tab.**

Sidenote is a Chrome side panel for online lessons. Select text, or pause the video and say what you noticed ("oh, _verdict_ is new to me"). Gemini turns it into a card with the meaning, the lesson's own example and your words. When you finish, you get a summary, a diagram and recall questions.

It runs on a free Gemini API key.

![The Sidenote panel showing three note cards](docs/images/panel.png)

## What it does

- **Follows one tab.** Highlights and speech count only while you're on the lesson tab.
- **Doesn't transcribe the video.** The microphone is off while the video plays.
- **Leaves out unrelated talk.** Remarks that aren't about the lesson go to a "Left out" list, where you can rescue them.
- **Understands mixed speech.** You can switch between Arabic and English. Notes can be in English, Arabic, or English with Arabic meanings.
- **Corrects gently.** If your remark conflicts with the lesson, the card keeps your words and adds the right fact.
- **Exports.** Download Markdown, print to PDF, or copy everything for Claude.

![A finished lesson with a summary, diagram, questions and notes](docs/images/review.png)

## Install

You need Chrome 116 or later. Sidenote isn't in the Chrome Web Store.

1. Click **Code**, then **Download ZIP**, and unzip it. Or run `git clone https://github.com/17-doha/sidenote.git`.
2. Keep the folder somewhere permanent. If you move it later, Chrome treats it as a new extension and your saved notes won't appear.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and choose the `extension` folder inside it.
5. Create a key in [Google AI Studio](https://aistudio.google.com/apikey). You don't need to turn on billing. Check that [your country is supported](https://ai.google.dev/gemini-api/docs/available-regions).
6. Open a lesson, click the Sidenote icon, paste your key and click **Follow the tab I'm on**.
7. Allow the microphone when Chrome asks.

## Use

| To                                     | Do this                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------- |
| Save a term or sentence                | Select it in the lesson                                                   |
| Say a note                             | Pause the video and speak                                                 |
| Say a note while the video plays       | Press Alt+Shift+N (Option+Shift+N on a Mac), or click **Talk over video** |
| Fix a card                             | Click its title or meaning                                                |
| Go back to an earlier lesson           | Close and reopen the panel, then look under **Earlier lessons**           |
| Get the summary, diagram and questions | Click **Finish**                                                          |

## Privacy

- Notes and your API key are stored unencrypted in your own Chrome profile. Sidenote has no server and no analytics.
- While the panel says **Listening**, each remark goes to Google's Gemini API with your highlights and the lesson text. That includes remarks that turn out to be unrelated, because Gemini is what sorts them.
- On Gemini's free plan, Google may use this content to improve its products, and people may review it. See the [Gemini API terms](https://ai.google.dev/gemini-api/terms).
- Turn the mic off for private conversations, and don't use Sidenote on confidential pages.
- Chrome asks for access to all sites because a lesson can be on any site. Sidenote adds its script only to the tab you choose.

## Limits

- Closing the panel stops note-taking. Saved cards stay, but remarks still being written are lost.
- Removing the extension deletes its notes, so export the ones you want to keep.
- It can't read PDFs opened in Chrome, or Chrome's own pages.
- Free Gemini limits vary by model. When one runs out, Sidenote tries another, then waits and retries.
- AI-written meanings can be wrong. Check anything important against the lesson.

## Development

Plain JavaScript modules, with no runtime dependencies and no build step.

```text
extension/        What Chrome loads
  background/     Service worker: opens the panel, relays the shortcut
  content/        Runs in the lesson: selections, media state, page text, highlights
  panel/          Side panel: when to listen, note queue, cards
    audio/        Microphone capture, split into one clip per remark
  permission/     Window that asks for the microphone
  review/         Summary, concept map and questions
  shared/         Storage, card display, export and the Gemini client
tests/
  unit/           Logic, run with Node's test runner
  e2e/            The real extension in Chromium, run with Playwright
docs/             Architecture and images
```

```sh
npm install
npm run check
npx playwright install chromium
npm run test:e2e
```

See [the architecture notes](docs/architecture.md) for how it fits together, and [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Author

Created by [Doha](https://github.com/17-doha), a machine learning engineer, for her own studying.

## Licence

[MIT](LICENSE)
