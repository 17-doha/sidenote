# Architecture

Sidenote is a Manifest V3 extension written in plain ES modules. Chrome runs the `extension/` folder as it is, with no build step and no runtime dependencies.

## How a note is made

```mermaid
flowchart LR
  subgraph Lesson tab
    content[content scripts]
  end
  subgraph Side panel
    tab[lesson-tab] --> study[study-session]
    recorder[audio/recorder] --> study
    study --> queue[note-queue]
    queue --> requests[gemini/requests]
    study --> notes[session-notes]
    study --> view[live-view]
  end
  content -- selections, media state --> study
  requests --> gemini[(Gemini API)]
  study --> storage[(chrome.storage.local)]
  storage --> review[review page]
```

1. `lesson-tab.js` injects the content scripts into the chosen tab. They report selections and whether media is playing.
2. `listening-state.js` decides whether the microphone may be open. `recorder.js` opens or closes it to match, and `remark-splitter.js` cuts the audio into one clip per remark.
3. `note-queue.js` batches highlights, typed notes and clips into spaced-out calls.
4. `session-notes.js` merges Gemini's answer into cards. Unrelated speech comes back as "left out".
5. `study-session.js` saves the session after every change. The review page reads it from storage.

## Decisions worth knowing

- **The side panel owns the session, not the service worker.** Chrome can stop a service worker at any time, and it has no microphone access. The cost is that closing the panel stops note-taking.
- **The microphone is released, not muted, when it isn't needed.** The Chrome and macOS microphone indicators stay truthful, and Bluetooth headphones keep their full sound quality during videos.
- **Gemini transcribes and filters in one call.** Judging relevance needs the lesson text anyway, and it copes with Arabic and English in the same sentence. The cost is that unrelated speech is sent to Google before it is discarded.
- **Highlights use the CSS Custom Highlight API.** The lesson page's own HTML is never changed.
- **Content scripts share one global object.** Chrome doesn't load content scripts as ES modules, so each file adds its functions to `__sidenoteParts`, and `main.js` starts them.
- **Only one panel runs at a time.** A Web Lock stops two windows from overwriting the same notes.

## Stored data

Everything is in `chrome.storage.local`, and `shared/storage.js` is the only file that touches it.

| Key            | Holds                                                                     |
| -------------- | ------------------------------------------------------------------------- |
| `settings`     | API key and note language                                                 |
| `session:<id>` | A lesson and its cards                                                    |
| `review:<id>`  | The summary, concept map and questions, with the session's `updated` time |
