# Ciphertrail

Hide a message in a walk. **[Try it here](https://sankar-qkv.github.io/ciphertrail/)**

![Writing a message and reading it back](docs/demo.gif)

Type something and a little character walks it across town. Save the video, send it to a friend, and they drop it back on the site to read what it says. Nothing is added to the video: the path itself is the message.

## How it works

Each letter is eight 0s and 1s, and every two digits become a step:

| Digits | Step |
| --- | --- |
| 00 | up |
| 01 | down |
| 10 | left |
| 11 | right |

So `h` (01101000) is down, left, left, up.

To read a video, the site watches which way the map slides behind the character and turns the steps back into letters.

- **Walls:** when something blocks the way, a step carries fewer digits. The reader has the same map, so it follows the same rule.
- **Mistakes:** the message length and a checksum are walked too. If a step is misread you get an error, not a wrong message.
- **Compression:** it reads the movement rather than exact pixels, so it copes with videos that have been squashed by other apps.

It all runs in the browser. Messages and videos are never uploaded.

## Run it

```
npm install
npm run dev
```

`npm test` runs the tests. `npm run test:compression` recompresses videos at several qualities and reads them back (needs ffmpeg).

## Good to know

- This is a toy, not encryption. Anyone who opens the video on the site can read it.
- Videos only work with the map they were made on. Changing the map breaks old ones.
- Works best in Chrome or Edge.

## Credits

Tiles and characters are from [Pixel Pack #2](https://opengameart.org/content/isaiah658s-pixel-pack-2) by isaiah658 (CC0). The font is DotGothic16.
