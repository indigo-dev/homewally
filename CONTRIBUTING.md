# Contributing to HomeWally

Follow the [HomeWally design guidelines](DESIGN_SYSTEM.md) for all UI work, including the design brief and review checklist in section 9. Use the [Wapp guide](docs/WAPPS.md) to create a Wapp. Read [AGENTS.md](AGENTS.md) before changing the core. Work on a branch and submit a pull request with tests and a short description. Run npm ci, npm run check and npm run build first. Use synthetic data for tests and screenshots.

Only submit code and assets that you can contribute under the [project license](LICENSE), AGPL-3.0-or-later. By submitting original work you offer it under those terms. Identify any third-party components and preserve their license notices. Do not include real credentials, invitation codes or private calendar links.

## Contributing Wapps

1. Fork HomeWally, create a branch, and add your Wapp under `wapps/<id>/` (following the [Wapp SDK guide](docs/WAPPS.md)).
2. Provide a `manifest.json` with a unique ID, version, author, English name and description, a category, and the permissions your Wapp needs (`network` is not allowed on bundled Store Wapps). Add a `preview.png` or `preview.jpg` you have permission to publish and set the matching filename in the manifest. Keep executable files and other assets self-contained.
3. Start `npm run dev` from the repository root and install your included Wapp from the **HomeWally Store** (**Settings → Wapps** or the Store button in navigation). The build accepts packages up to 2 MB. Run `npm run check` and `npm run build` before submitting.
4. Open a pull request with your Wapp's source, preview, and a short test guide. Include the license or redistribution terms for the code and assets. For updates, increase the manifest version.

The maintainers review contributions before publication. Accepted Wapps are included in the next Web and Android builds. The official badge is managed in `wapps/catalog.json`. The public Store shows previews. See the [Wapp SDK guide](docs/WAPPS.md) for the capabilities provided by HomeWally.
