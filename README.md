# tubetube

Create AI videos from your terminal. Songs, narrations and dialogue videos —
written, illustrated, animated and edited by [TubeTube](https://www.tubetube.io).

```bash
npx tubetube login
npx tubetube create --title "Counting song" --style "Pixar-style 3D" \
    --lyrics-file song.txt --scene-duration 5 --wait --download
```

## About TubeTube

[TubeTube](https://www.tubetube.io) is an AI video generator that turns song
lyrics or a short story into a finished, edited multi-scene video in one run.
Suno V6 or ElevenLabs Music composes and sings the song, or ElevenLabs narrates
the story. The text is storyboarded to the timing of the audio, scene images are
generated in sequence so the characters stay consistent (up to 5 reference
images), and each scene is animated by one of 15 selectable video engines
(Magi-2, Kling 2.5, 2.6 and 3, Google Veo 3.1, Gemini Omni Flash, Seedance 2,
Hailuo 2.3) in one of 113 visual styles. You get an MP4 in 16:9 or 9:16 at the
engine's resolution (720p to 1080p), plus every scene image, clip and audio
file.

- A finished video takes about 13 minutes to generate (median of 1,372 videos,
  15 October to 13 December 2026).
- A 2-3 minute video cost a median 904 credits, about $10 at the base rate of
  $0.011 per credit (265 videos, same period). Magi-2 costs more: 16 credits
  per second of video.
- Plans start at $22/month for 2,000 credits. In most countries, new accounts
  get 1,000 credits at signup, valid for 7 days, with no card required; they
  aren't granted everywhere (in India, a one-off $4 pack of 1,000 credits
  replaces them).

The CLI and the web app use the same pipeline and the same credits.

## Installation

No installation needed — `npx tubetube <command>` always runs the latest
version. To keep it around:

```bash
npm install -g tubetube
```

Requires Node.js 18.17 or newer. No dependencies.

## Authentication

Create a key on the [Account page](https://www.tubetube.io/settings#api-keys),
then:

```bash
tubetube login              # asks for the key, verifies it, stores it
tubetube login --key tt_live_…   # non-interactive
tubetube whoami             # account, plan, credit balance
tubetube logout
```

The key lives in `~/.tubetube/config.json`, readable by you only. In CI, set
`TUBETUBE_API_KEY` instead — it takes precedence and nothing is written to disk.

## Creating a video

```bash
# The cheapest way to start: see what it costs, launch nothing
tubetube create --title "My song" --style "Pixar-style 3D" \
    --lyrics-file song.txt --dry-run

# Launch it and follow along until the file is on your disk
tubetube create --title "My song" --style "Pixar-style 3D" \
    --lyrics-file song.txt --wait --download

# Reuse every setting of a previous video with new lyrics
tubetube create --from a1b2c3d4 --lyrics-file new-song.txt --wait

# Pipe the text in
cat script.txt | tubetube create --type narration --style "Watercolor storybook"
```

Useful options (`tubetube help create` lists them all):

| Option | Meaning |
| --- | --- |
| `--type` | `song` (default), `narration`, `dialogue` |
| `--format` | `16:9` (default) or `9:16` for shorts |
| `--style` | Visual style name — see `tubetube styles` |
| `--engine` | Video engine — see `tubetube engines` |
| `--scene-duration` | Seconds per scene. Default: 10, or the engine's own default when it has no 10-second clips. 5 changes the picture twice as often, which suits fast lyrics, and costs a little more |
| `--duration` | Target length of the finished video, in seconds |
| `--dry-run` | Print the credit cost and stop |
| `--wait` | Follow progress until the video is ready |
| `--download` | With `--wait`, download the result when it finishes |

Credits are reserved when the job starts; whatever is not produced is refunded
automatically.

## Following and fetching

```bash
tubetube list                        # your videos, newest first
tubetube list --status processing
tubetube watch a1b2c3d4              # live progress bar until it finishes
tubetube get a1b2c3d4                # steps, credits, files
tubetube assets a1b2c3d4             # every file with its size
tubetube download a1b2c3d4           # the finished video
tubetube download a1b2c3d4 --all --output-dir ./out   # every scene, image and audio file
tubetube download a1b2c3d4 --url-only                 # signed URLs, valid one hour
tubetube delete a1b2c3d4 --yes
```

Video ids can be shortened: the first 8 characters shown by `tubetube list` are
enough.

Downloads made without a subscription carry a small `tubetube.io` mark;
subscribing removes it from every video you have already made.

## Scripting

Output is text by default. Every command that returns data prints JSON with
`-o json` (or `--json`), and every command exits non-zero on failure, including
when a generation fails.

```bash
id=$(tubetube create --title "Nightly" --style "Soft 3D render" \
      --lyrics-file today.txt -o json | jq -r .video.id)
tubetube watch "$id" -o json
tubetube download "$id" --output-dir ./out
```

## Reference

```bash
tubetube styles           # visual styles (--all for the full catalogue)
tubetube engines          # video engines and their scene durations
tubetube options -o json  # every accepted value, machine-readable
```

## Shell completion

```bash
source <(tubetube completion zsh)    # or bash
tubetube completion fish > ~/.config/fish/completions/tubetube.fish
```

## Environment

| Variable | Effect |
| --- | --- |
| `TUBETUBE_API_KEY` | Use this key instead of the stored one |
| `TUBETUBE_API_URL` | Point the CLI at another instance |
| `NO_COLOR` | Disable colours |

## API

The CLI is a thin client over the public API: the commands that talk to
TubeTube use the endpoints below (`create` asks for a quote before it launches
anything).

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/me` | Account, plan, credits |
| `GET /api/v1/videos` | List videos |
| `POST /api/v1/videos` | Create and launch |
| `GET /api/v1/videos/{id}` | Status, steps, files |
| `DELETE /api/v1/videos/{id}` | Delete |
| `GET /api/v1/videos/{id}/download` | Signed URLs |
| `POST /api/v1/quote` | Price a video without launching it |
| `GET /api/v1/options` | Styles, engines, models |

Authenticate with `Authorization: Bearer tt_live_…`. Errors always come back as
`{ "error": { "code": "…", "message": "…" } }`.
