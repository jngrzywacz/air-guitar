# Air Guitar

Hold a chord on the screen with your thumb and swing the phone to strum.

- Down and up strums sound different, harder swings are louder, no chord = a muted "chk"
- Four chord sets, three guitar sounds, all made in code (no sound files)
- Fretboard mode (in settings): tap spots on frets 1–5 to press them, tap the left end to mute a string; the app names whatever chord you make
- No motion sensor? Swipe across the strings, or use a computer: keys 1–6 hold a chord, Space and the up arrow strum
- Installs to the home screen and works offline
- No accounts, ads or tracking. Plain HTML, CSS and JavaScript, no build step

## Files

| File | What it does |
| --- | --- |
| `strum.js` | Finds strums in the motion sensor data. Tune the feel with the numbers at the top |
| `audio.js` | The strings, amps and hall |
| `stage.js` | Lights, strings, chord and crowd |
| `glyphs.js` | The lettering |
| `main.js` | Touch, settings, chord sets, start-up |
| `sw.js` | Offline copy. A new version shows up the second time the app is opened |

`dev/` is only for working on the app: `serve.ps1` runs it at http://localhost:8123,
`tests.html` (open it through that address) runs the tests, `icons.ps1` draws the icons.
