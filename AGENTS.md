# Shipping product updates

For each user-requested DEX AI Studio product upgrade, deliver the source change **and** a matching Windows release. Update the package version and lockfile, add concise version-specific notes, run lint and tests, and build and exercise the packaged application. Review the intended public files and scan for secrets before pushing.

Push the reviewed source history to `main`, then push the matching `v<package version>` tag to run `.github/workflows/release.yml`. Verify the published stable release contains the installer, portable executable, companion updater, SHA256 manifest and build information before reporting it as shipped. Keep the installer and portable asset names stable: clients select these names and validate the GitHub release digests. Never replace an existing version with a different build. Documentation-only changes do not need a new binary.
