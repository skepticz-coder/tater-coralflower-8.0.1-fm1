# CoralFlower × TATER

The browser runs the C4 player and CoralFlower firmware in an AudioWorklet, with the upstream FM-1 panel. This build leaves hardware firmware, physical flash and upstream source files untouched. Lesson mode starts with a fresh temporary virtual device. Free play has a separate browser save. Changing mode restarts the instrument.

## Playing

Open the generated index.html in Chrome or Edge. Press Start lesson, then OCT+ to open the list and OCT+ again to enter Let the pad in. Space starts playback. Follow the live screen, then press Space again to stop when prompted. For the white-key exercise, type Q B Q B N B M Q on a US keyboard. Press = to finish. Use Open .tcf4 to choose a different compatible pack. Select Free play and Start free play to use the panel without lessons. MIDI access is optional.

## Building and verifying

See .github/workflows/tater-web.yml for the Linux build, the Emscripten compiler command and the headless Chrome play test. The page embeds the Wasm binary, worklet, keyboard map and default lesson, so it can be opened as a single file. Use a secure context for network hosting. The browser checks both CRCs and the C4 envelope. The firmware validates the C4 payload.

GPL-3.0-only. Source and notices are in this repository, including firmware/LICENSING.md. Based on CoralFlower, ChoralRoot, Felucca, Melodee, TATER and Teachie Beachie.
