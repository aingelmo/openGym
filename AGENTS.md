# Fork specifics (aingelmo/openGym)

Fork-only instructions. Upstream DuarteSantos8/openGym does not have this file; `CLAUDE.md` stays
exactly as upstream wrote it, so merging upstream never conflicts here.

This checkout is a fork: `origin` is upstream, `fork` is aingelmo/openGym.

- Version: `<upstream version>-fork.<n>` (e.g. `1.4.6-fork.1`), never an upstream number. Bump
  `frontend/package.json`, `api/package.json` and both `package-lock.json`, and add a
  `## vX.Y.Z-fork.N (YYYY-MM-DD)` CHANGELOG section.
- Release: commit, `git tag -a vX.Y.Z-fork.N -m ...`, `git push fork main`,
  `git push fork vX.Y.Z-fork.N`, then `gh release create vX.Y.Z-fork.N --repo aingelmo/openGym
  --notes-file <the CHANGELOG section>`.
- Images: push and release events do not start workflows in the fork. Run
  `gh workflow run docker-publish.yml --repo aingelmo/openGym --ref vX.Y.Z-fork.N`; it publishes
  `ghcr.io/aingelmo/opengym-{api,web,mcp}` (multi-arch). `release-assets.yml` and `mirror.yml`
  fail on a fork release (no APKs, no GitLab token): ignore or disable them.
- Homelab: `~/projects/homelab`, `apps/opengym`, pins these images by tag and digest; Renovate
  opens the `-fork.N` bump PR.
