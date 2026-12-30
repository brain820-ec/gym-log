# Gym Log

A web app (`docs/`, served by GitHub Pages from `main`) that syncs to each person's own Google Sheet through `google-sheet/Code.gs`.
Pushing to `main` publishes to everyone who uses the app.

## Google Sheet changes

Several people have deployed their own copy of `Code.gs`, and app updates do not update it. So:

- **Warn the owner before publishing anything that needs a change to the Google Sheet setup**: any edit to `Code.gs`, the tabs, the column headings, or the data the app and script exchange. Say who is affected, exactly what they must do, and what happens if they do not.
- Prefer solutions that leave `Code.gs` alone.
- When it must change, keep the app working with scripts already deployed, never lose logged workouts, and upgrade existing sheets in place.

## Releases

Use semantic versioning: patch for fixes, minor for features, major when people must update their Google Sheet setup.
For each release:

1. Set `VERSION` in `docs/app.js` and the matching cache name in `docs/sw.js`.
2. Add an entry to `CHANGELOG.md` with a **Google Sheet** line saying what, if anything, people must do.
3. If `Code.gs` changed, update the fingerprint in `tests/release.test.js` after giving the warning above.
4. Run `node --test tests/*.test.js`, push, then tag the commit `vX.Y.Z`.
