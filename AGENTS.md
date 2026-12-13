# Fork specifics (aingelmo/openGym)

Fork-only instructions. Upstream DuarteSantos8/openGym does not have this file; `CLAUDE.md` stays
exactly as upstream wrote it, so merging upstream never conflicts here.

This checkout is a fork: `origin` is upstream, `fork` is aingelmo/openGym.

- Keep the fork thin and additive: one branch per change off `fork/main`, no reformatting, no new
  dependencies (CONTRIBUTING.md makes dependency-light a hard constraint), the unit test beside the
  helper in `src/lib`, CHANGELOG written at release time only. Rebase the fork's own commits onto
  each upstream tag; never merge upstream into them.
- Version: `<upstream version>-fork.<n>` (e.g. `1.4.6-fork.1`), never an upstream number. Bump
  `frontend/package.json`, `api/package.json` and both `package-lock.json`, and add a
  `## vX.Y.Z-fork.N (YYYY-MM-DD)` CHANGELOG section. The suffix is not free: `compareSemver` in
  `frontend/src/lib/update.js` runs `Number` over each dot part, so `6-fork` is NaN and the patch
  reads as 0 — `1.4.6-fork.1` against `1.4.6-fork.2` compares equal (the app never offers its own
  next release) and against upstream `1.4.6` compares older (it offers upstream's). `VITE_UPDATE_REPO`
  is not set in `docker-publish.yml`, so the published web image falls back to `DuarteSantos8/openGym`.
  Fix that parser and that variable together before trusting the update prompt.
- Release: commit, `git tag -a vX.Y.Z-fork.N -m ...`, `git push fork main`,
  `git push fork vX.Y.Z-fork.N`, then `gh release create vX.Y.Z-fork.N --repo aingelmo/openGym
  --notes-file <the CHANGELOG section>`.
- Images: push and release events do not start workflows in the fork. Run
  `gh workflow run docker-publish.yml --repo aingelmo/openGym --ref vX.Y.Z-fork.N`; it publishes
  `ghcr.io/aingelmo/opengym-{api,web,mcp}` (multi-arch). `release-assets.yml` and `mirror.yml`
  fail on a fork release (no APKs, no GitLab token): ignore or disable them.
- Homelab: `~/projects/homelab`, `apps/opengym`, pins these images by tag and digest; Renovate
  opens the `-fork.N` bump PR.

## Development environment (Hermes container, `/opt/data/work/opengym`)

The rule here is that this checkout is developed the way upstream develops: same Node, same
install flags, same check commands. Anything invented locally is a fork of the toolchain on top of
a fork of the app.

- Node: this container ships 26.12.1, the major CI pins (`NODE_VERSION: 26` in
  `.github/workflows/`) and the one `api/Dockerfile` and `web/Dockerfile` build from
  (`node:26-alpine`). The exception is the MCP image, `mcp/Dockerfile` on `node:22.23.4-alpine`,
  while its CI job runs on 26: an MCP change that is green here can still ship on 22. Do not add
  nvm, fnm or a second Node: matching CI is the point. The "Node 22" line in `CLAUDE.md` is stale
  upstream text for the app, not the version to install.
- Install exactly as CI does: `npm ci --no-audit --no-fund` at the root (js-yaml),
  `npm ci --ignore-scripts --no-audit --no-fund` in `frontend/`,
  `npm ci --omit=optional --no-audit --no-fund` in `api/`, `npm ci --no-audit --no-fund` in `mcp/`.
- Reproducible here, using the workflow's own commands: the `frontend`, `api`, `mcp`, `catalogue`
  and `routines` jobs of `.github/workflows/test.yml`.
- Not reproducible here: the `images` job (in this container docker is denied to the agent by
  policy) and the `android` job (no Java 21, no Android SDK, no Gradle). A change only those would
  catch is verified by pushing, never by a local guess.
