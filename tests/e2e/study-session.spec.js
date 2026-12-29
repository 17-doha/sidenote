import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import { toneWav } from './support/audio.js';
import { FakeGemini } from './support/fake-gemini.js';
import { startLessonSite } from './support/lesson-site.js';

const EXTENSION = path.resolve('extension');
let folder, site, context, panel, lesson, gemini;

const listening = () => expect(panel.locator('#statusText')).toHaveText(/^Listening/);
const cards = () => panel.locator('#cards .card');
const highlight = (page, selector) =>
  page.locator(selector).evaluate((node) => getSelection().selectAllChildren(node));

test.beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'sidenote-'));
  const mic = path.join(folder, 'mic.wav');
  await writeFile(
    mic,
    toneWav(8, (second) => second === 2 || second === 3),
  ); // loops
  site = await startLessonSite();
  context = await chromium.launchPersistentContext(path.join(folder, 'profile'), {
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${mic}`,
      '--autoplay-policy=no-user-gesture-required',
      '--disable-audio-output', // CI machines have no sound card
    ],
  });
  gemini = new FakeGemini();
  await gemini.install(context);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));

  panel = await context.newPage();
  await panel.goto(new URL('/panel/panel.html', worker.url()).href);
  await panel.fill('#firstKey', 'test-key');
  await panel.click('#saveKey');
  await expect(panel.locator('#useTab')).toBeEnabled();
  await panel.fill('#link', `${site.url}/lesson`);
  const opened = context.waitForEvent('page');
  await panel.press('#link', 'Enter');
  lesson = await opened;
  await lesson.waitForLoadState();
  await lesson.bringToFront();
  await listening();
});
test.afterEach(async () => {
  await context?.close();
  site?.close();
  await rm(folder, { recursive: true, force: true });
});

test('keeps remarks about the lesson and leaves out the rest', async () => {
  await expect(cards()).toContainText(['Meridian']);
  await expect(cards().first()).toContainText('Check: Meridian is the example company.');
  await expect(panel.locator('#ignored .line').first()).toContainText('What is for dinner');
  await expect(cards()).toHaveCount(1);
  expect(gemini.requests[0]).toContain('The schema has two fields');
  expect(gemini.requests[0]).not.toContain('Site menu');
});

test('closes the mic while the lesson plays, except to talk over it once', async () => {
  const player = lesson.frameLocator('iframe').locator('#player');
  await player.evaluate((media) => {
    media.play(); // not awaited, so a stuck player fails the next check instead of hanging
  });
  await expect(panel.locator('#statusText')).toHaveText(/^Video playing, mic off/);
  await expect(panel.locator('#status')).not.toHaveClass(/on/);
  await panel.locator('#over').evaluate((button) => button.click());
  await expect(panel.locator('#statusText')).toHaveText(/^Listening over the video/);
  await expect(panel.locator('#statusText')).toHaveText(/^Video playing, mic off/);
  await player.evaluate((media) => media.pause());
  await listening();
});

test('saves highlights from the lesson tab only', async () => {
  await panel.locator('#mic').evaluate((button) => button.click());
  await highlight(lesson, 'em');
  await expect(cards().filter({ hasText: 'Meaning of verdict' })).toHaveCount(1);
  await expect
    .poll(() => lesson.evaluate(() => CSS.highlights.get('sidenote-term')?.size))
    .toBeGreaterThan(0);

  const before = await cards().count();
  const other = await context.newPage();
  await other.goto(`${site.url}/other`);
  await expect(panel.locator('#statusText')).toHaveText(/not on the lesson tab/);
  await highlight(other, '#text');
  await other.waitForTimeout(2000);
  await expect(cards()).toHaveCount(before);
});

test('finishing opens a review, and the lesson can be continued later', async () => {
  await panel.locator('#mic').evaluate((button) => button.click());
  await panel.fill('#typed', 'why a verdict?');
  await panel.press('#typed', 'Enter');
  await expect(cards().filter({ hasText: 'why a verdict?' })).toHaveCount(1);

  const opened = context.waitForEvent('page');
  await panel.click('#finish');
  const review = await opened;
  await expect(review.locator('.diagram')).toBeVisible();
  await expect(review.locator('#quiz')).toContainText('What does a judge return?');
  await expect(review.locator('#notes')).toContainText('why a verdict?');

  await expect(panel.locator('.past')).toHaveCount(1);
  await panel.reload();
  await panel.click('text=Continue');
  await expect(cards().filter({ hasText: 'why a verdict?' })).toHaveCount(1);
});
