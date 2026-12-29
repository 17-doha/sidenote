import { createServer } from 'node:http';
import { toneWav } from './audio.js';

const LESSON = `<title>Grading with a judge</title>
<nav>Site menu</nav>
<main>
  <p>Meridian is a fictional consultancy. Its judge returns a <em>verdict</em> for each case.</p>
  <p>The schema has two fields, explanation and verdict. ${'The team wrote every case by hand. '.repeat(12)}</p>
</main>
<iframe src="/player"></iframe>`;

const PAGES = {
  '/lesson': ['text/html', LESSON],
  '/player': ['text/html', '<audio id="player" src="/lecture.wav" controls></audio>'],
  '/other': ['text/html', '<title>Other</title><p id="text">Nothing to do with the lesson.</p>'],
  '/lecture.wav': ['audio/wav', toneWav(60, () => true)],
};

/** Serves a small lesson with an embedded player. */
export async function startLessonSite() {
  const server = createServer((request, response) => {
    const [type, body] = PAGES[request.url] ?? [];
    response.writeHead(body ? 200 : 404, { 'content-type': type ?? 'text/plain' }).end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
