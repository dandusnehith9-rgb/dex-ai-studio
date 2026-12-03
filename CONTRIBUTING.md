# Contributing

Use Windows x64, Node 24+ and npm. Run `npm ci`, `npm test`, `npm run lint`, and `npm run build`. Launch with `npm start`. Build Windows artifacts with `npm run package`, then run `npm run smoke` against the unpacked executable.

Branch from `main`. Keep IPC contracts narrow, validate inputs in the main process, and keep credentials out of React state except during entry. Add a regression test for changed security or persistence behavior. Describe observable changes, verification and integration prerequisites in the pull request. Use synthetic fixtures instead of actual conversation histories.
