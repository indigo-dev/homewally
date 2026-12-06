# Contributing Wapps

1. Fork HomeWally, create a branch, and add your Wapp under `wapps/<id>/`. Use the [Study Timer](wapps/study-timer/) as a starting point.
2. Provide a `manifest.json` with a unique ID, version, author, English name and description, a category, and the permissions your Wapp needs. Add a `preview.png` or `preview.jpg` you have permission to publish and set the matching filename in the manifest. Keep executable files and other assets self-contained.
3. Start `npm run dev` from the repository root, open **Wapps Store** in the app navigation, and activate your included Wapp. The build accepts packages up to 2 MB. Run `npm run check` and `npm run build` before submitting.
4. Open a pull request with your Wapp's source, preview, and a short test guide. Include the license or redistribution terms for the code and assets. For updates, increase the manifest version.

The maintainers review contributions before publication. Accepted Wapps are included in the next Web and Android builds. The official badge is managed in `wapps/catalog.json`. The public Store shows previews. See the [Wapp SDK guide](docs/WAPPS.md) for the capabilities provided by HomeWally.
