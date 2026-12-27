import { youtube } from './video';

const id = 'dQw4w9WgXcQ';
test.each([
  [`https://www.youtube.com/watch?v=${id}&t=10`, false],
  [`https://youtu.be/${id}?si=abc`, false],
  [`https://m.youtube.com/watch?v=${id}`, false],
  [`https://youtube.com/shorts/${id}`, true],
  [`https://www.youtube.com/live/${id}`, false],
])('reads %s', (link, tall) => {
  expect(youtube(link)).toEqual({ id, tall });
});

test.each([
  undefined,
  '',
  'not a link',
  'http://youtu.be/handmade001',
  'https://name@youtu.be/handmade001',
  `https://youtube.com.evil.test/watch?v=${id}`,
  `http://www.youtube.com/watch?v=${id}`,
  'https://www.youtube.com/@SomeChannel',
  'https://youtu.be/"><script>',
  'https://clips.twitch.tv/Something',
])('refuses %s', (link) => {
  expect(youtube(link)).toBeUndefined();
});
