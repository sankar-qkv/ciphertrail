<div align="center">

# Ciphertrail

**This little guy isn't lost. He's spelling something.**

![Writing a message and reading it back](docs/demo.gif)

[sankar-qkv.github.io/ciphertrail](https://sankar-qkv.github.io/ciphertrail/)

</div>

Inspired by the old Pokémon games: a small town, a little trainer-looking guy, and a secret in where he walks.

Type a message and a character walks it across town. Save the video and send it to a friend. To anyone else it's just someone wandering around. Your friend drops it on the site and the message pops out.

Nothing is hidden in the video file. **The walk is the message.**

## Crack one yourself

Here's a walk:

> ↓ ← ← ↑ &nbsp;&nbsp; ↓ ← ← ↓

And here's the code:

| ↑ | ↓ | ← | → |
| :-: | :-: | :-: | :-: |
| 00 | 01 | 10 | 11 |

Swap each arrow for its two digits. Every four arrows make one letter.

<details>
<summary><b>Hint</b></summary>
<br>

The first four arrows give `01 10 10 00`, so `01101000`. Computers use that number for one letter of the alphabet. `a` is `01100001`, `b` is `01100010`, `c` is `01100011`... keep counting.

</details>

<details>
<summary><b>Answer</b></summary>
<br>

| Walk | Digits | Letter |
| --- | --- | :-: |
| ↓ ← ← ↑ | 01 10 10 00 | **h** |
| ↓ ← ← ↓ | 01 10 10 01 | **i** |

It says **hi**. Hi!

</details>

<details>
<summary><b>Too easy? Try this one</b></summary>
<br>

> ↓ → ← ↓ &nbsp;&nbsp; ↓ ← → →

<details>
<summary>Answer</summary>
<br>

`01111001` is **y** and `01101111` is **o**. Yo.

</details>
</details>

## How it works

```
hi
 → 01101000  01101001     letters become digits
 → ↓ ← ← ↑   ↓ ← ← ↓      digits become steps
 → a walk on video        send it to a friend
 → ↓ ← ← ↑   ↓ ← ← ↓      the site watches the steps
 → 01101000  01101001     steps become digits
 → hi
```

Going in is easy: letters to digits, digits to steps. Coming back out is the fun part, because the site has to work out the steps just by watching the video.

<details>
<summary><b>How does it read a video?</b></summary>
<br>

The character always stays in the middle of the screen and the town slides past behind them. So the site watches the town:

- town slides **up** → they walked **down**
- town slides **right** → they walked **left**

Do that for the whole video and you have every step.

</details>

<details>
<summary><b>What if there's a tree in the way?</b></summary>
<br>

You can't walk through a tree, so that step has fewer choices and carries less:

| Ways open | Code |
| :-: | --- |
| 4 | 00, 01, 10, 11 |
| 3 | 0, 10, 11 |
| 2 | 0, 1 |
| 1 | nothing, just keep walking |

The reader has the same map. It knows where the character is standing and which ways were open, so it always uses the same row.

</details>

<details>
<summary><b>What if it reads a step wrong?</b></summary>
<br>

The walk carries three extras along with your message:

1. A little dance at the start (↑ ↓ ↑ ↓) that means "message coming".
2. The length, so the reader knows where to stop.
3. A checksum, which is a number worked out from the message.

The reader works out that number again. If it doesn't match, you get an error instead of a wrong message.

</details>

<details>
<summary><b>What if an app squashes the video?</b></summary>
<br>

Usually fine. The reader follows movement, not exact pixels. I squashed 20 videos at three quality levels and read them all back:

| Quality | Read correctly |
| --- | :-: |
| Normal | 20 / 20 |
| Bad | 20 / 20 |
| As bad as the video format allows | 19 / 20 |

The one that failed gave an error, not a wrong message.

</details>

<details>
<summary><b>Is it actually secret?</b></summary>
<br>

It's sneaky, not secure. Anyone who knows about this site can read your video, so keep your passwords out of it. Nothing gets uploaded though: it all runs in your browser.

</details>

## Run it yourself

```
npm install
npm run dev
```

`npm test` runs the tests, and `npm run test:compression` does the video squashing (needs ffmpeg). It works best in Chrome or Edge.

If you change the map in `src/world.js`, old videos stop working, because the map is part of the code.

## Credits

Town and characters from [Pixel Pack #2](https://opengameart.org/content/isaiah658s-pixel-pack-2) by isaiah658 (CC0). Font: DotGothic16.

Inspired by Pokémon, but a fan-made project with no Nintendo art or code in it. Not affiliated with Nintendo, Game Freak or The Pokémon Company.
