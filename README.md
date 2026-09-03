# tubetube

Create AI videos from your terminal. Songs, narrations and dialogue videos —
written, illustrated, animated and edited by [TubeTube](https://www.tubetube.io).

```bash
npx tubetube login
npx tubetube create --title "Counting song" --style "Pixar-style 3D" \
    --lyrics-file song.txt --scene-duration 5 --wait --download
```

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
| `--scene-duration` | Seconds per scene. **5 keeps the visuals on the beat**; 10 makes them lag behind fast lyrics |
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

Every command accepts `-o json` (or `--json`) and exits non-zero on failure,
including when a generation fails.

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

The CLI is a thin client over the public API; every command maps to one call.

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
