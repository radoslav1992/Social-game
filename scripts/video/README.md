# Videos

Films the game itself and turns it into a narrated video, wide (1920x1080) and tall (1080x1920). Nothing here is part of the game or its build. The steps follow the video pipeline of the Excel exercises project.

```sh
npm run dev -- --port 5199                      # leave this running
node scripts/video/look.cjs hero tall dash duck  # six small frames of these shots, to check a camera
node scripts/video/make.cjs hero wide            # all steps, into scripts/video/out/hero-wide.mp4
node scripts/video/make.cjs hero wide loop       # nine silent seconds for the website
```

It needs `ffmpeg`. Without a graphics card, filming takes about ten minutes per format, and saving a file in `src/` meanwhile reloads the game and spoils the shot.

| Step | What it does |
|---|---|
| `film` | Plays each shot in a browser, frame by frame, so a slow computer still gets a smooth film. Finished shots are kept. To film one again, add `film shot=duck`. |
| `overlay` | Draws the words as they are spoken, and the sign at the end, from `overlay.html`. |
| `sound` | Plays back every sound the game made during the film, and mixes it with the narration, the music and a few extra effects. |
| `build` | Puts the three together. |

## The "hero" video

A hero beats each boss's trick while the towers fire. It is 22.6 seconds long and cut to its music.

- `hero/video.cjs` holds when each shot starts, the words, and which effect lands where.
- `hero/shots.js` holds what happens in each shot: board, towers, enemies, moves and camera.
- `hero/audio/` holds the narration, the music and three effects. All were made with ElevenLabs: the voice is "Matt - Dramatic Radio Podcast Host" with the model `eleven_v4`. `words.json` says when each word is spoken.

For another video, copy the `hero` folder and give it its own shots and audio.

## Pictures for the website

`node scripts/pages/pictures.cjs` takes the pictures in `public/pages` the same way. Run it again when a hero, tower or boss changes its looks. Add names to take only some: `garden sandpit snow pool moon faces phone`.
