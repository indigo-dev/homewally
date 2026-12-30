# Third-party notices

The [HomeWally license](LICENSE) applies only to original HomeWally material. Third-party components retain their own terms. Redistribute the applicable notices with copies.

## Runtime packages and fonts

- @capacitor/android 8.6.2 — [MIT](public/notices/@capacitor-android.txt)
- @capacitor/core 8.6.2 — [MIT](public/notices/@capacitor-core.txt)
- @fontsource-variable/bitcount-single 5.3.1 — [OFL-1.1](public/notices/@fontsource-variable-bitcount-single.txt)
- @fontsource-variable/doto 5.3.1 — [OFL-1.1](public/notices/@fontsource-variable-doto.txt)
- @fontsource-variable/geist 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-geist.txt)
- @fontsource-variable/geist-mono 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-geist-mono.txt)
- @fontsource-variable/inter 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-inter.txt)
- @fontsource-variable/inter-tight 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-inter-tight.txt)
- @fontsource-variable/manrope 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-manrope.txt)
- @fontsource-variable/open-sans 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-open-sans.txt)
- @fontsource-variable/plus-jakarta-sans 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-plus-jakarta-sans.txt)
- @fontsource-variable/sora 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-sora.txt)
- @fontsource-variable/space-grotesk 5.3.0 — [OFL-1.1](public/notices/@fontsource-variable-space-grotesk.txt)
- @fontsource/ibm-plex-mono 5.3.0 — [OFL-1.1](public/notices/@fontsource-ibm-plex-mono.txt)
- @maplibre/maplibre-gl-leaflet 0.1.4 — [ISC](public/notices/maplibre-gl-leaflet.txt)
- firebase 13.5.1 — © Google LLC, [Apache-2.0](public/notices/firebase.txt), including idb 7.1.1 ([ISC](public/notices/idb.txt))
- jsqr 1.4.0 — [Apache-2.0](public/notices/jsqr.txt)
- leaflet 1.9.4 — [BSD-2-Clause](public/notices/leaflet.txt)
- maplibre-gl 6.23.1 — [BSD-3-Clause](public/notices/maplibre-gl.txt) and [bundled dependencies](public/notices/maplibre-dependencies.txt)
- qrcode-generator 2.0.4 — [MIT](public/notices/MIT.txt)
- react 19.3.1 — [MIT](public/notices/react.txt)
- react-dom 19.3.1 — [MIT](public/notices/react-dom.txt)
- scheduler 0.28.0 — [MIT](public/notices/scheduler.txt)
- tslib 2.9.1 — [0BSD](public/notices/tslib.txt)

## Symbols and weather

[Symbol sets](public/symbols/LICENSES.md) and [symbol extraction](scripts/fetch-symbols.mjs) document the upstream sources. Assets are selected and renamed for HomeWally. Creative Commons terms continue to apply to the respective artwork and adaptations.

- [Microsoft Fluent Emoji](public/notices/fluentui-emoji.txt), [Tabler](public/notices/tabler-icons.txt), [Phosphor](public/notices/core.txt), [Lucide](public/notices/lucide.txt), [Emojibase](public/notices/emojibase.txt)
- [Google Noto Emoji graphics](https://github.com/googlefonts/noto-emoji) under [Apache 2.0](public/notices/material-design-icons.txt)
- [Twemoji](https://github.com/jdecked/twemoji) © Twitter, Inc. and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [OpenMoji](https://openmoji.org/) by the OpenMoji contributors under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [Meteocons by Bas Milius](public/notices/weather-icons.txt), [Google Material Symbols](public/notices/material-design-icons.txt) and Microsoft Fluent Emoji. See [weather sources](scripts/fetch-weather-icons.mjs).

## Android wake word

[Vosk](https://github.com/alphacep/vosk-api) and its English model [vosk-model-small-en-us-0.15](https://alphacephei.com/vosk/models), © 2020 Alpha Cephei Inc, are used under [Apache 2.0](public/notices/vosk.txt). The model license is stated on the publisher's model page; the archive itself contains no license text. [The Android setup script](scripts/fetch-wakeword.mjs) downloads the model. The Vosk library includes [Kaldi](https://github.com/kaldi-asr/kaldi), OpenFst and [OpenBLAS](https://github.com/OpenMathLib/OpenBLAS) and uses [JNA](https://github.com/java-native-access/jna); see [the notices](public/notices/vosk.txt). No rights to external models or services are granted by the HomeWally license.
