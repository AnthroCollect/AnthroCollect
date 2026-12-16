# CI/CD

## Pipeline

CI runs on pushes and pull requests to `main` and `dev`:

```text
build-app.yml (one install: lint → format → tests → form validation → build → zip)
  → validate-deploy-pipeline (synk install smoke test + ZIP integrity check)
    → deploy-demo.yml (pushes only; uses the same artifact, no rebuild)
```

- `.github/workflows/ci.yml` orchestrates the pipeline. PRs never receive deployment secrets or deploy.
- `.github/workflows/build-app.yml` is reusable and installs the pnpm version pinned in `app/package.json`, uses Node 22 from `.nvmrc`, and caches the pnpm store using `app/pnpm-lock.yaml`. Installation uses `--frozen-lockfile`.
- `.github/workflows/deploy-demo.yml` is reusable and called only after CI passes on a push. Both `main` and `dev` deploy to the configured demo server, as before. There is no separate `demo` branch trigger.
- Deployments share a concurrency group so uploads/activations do not overlap. PR checks are cancelled when superseded; push runs are not interrupted because they may be deploying.
- All workflows use read-only repository permissions and bounded job timeouts.

## Bundle artifact

`app-bundle` contains `app-bundles/bundle-v<package version>.zip`. The ZIP contains the built app under `app/`, resolved forms under `app/forms/`, and custom question types under `app/question_types/`.

Artifacts are retained for one day. Artifact compression is disabled because the bundle is already compressed. Missing bundles fail upload, and `unzip -t` checks ZIP integrity before deployment. This does not replace Synkronus semantic validation or device testing.

## Deployment setup

Configure these repository secrets:

| Secret | Purpose |
| --- | --- |
| `DEV_SYNK_URI` | Synkronus server API URL |
| `DEV_SYNK_ADMIN` | Synkronus username |
| `DEV_SYNK_PASSWORD` | Synkronus password |

CI and deployment extract `synk` from the public image `ghcr.io/opendataensemble/synkronus-cli:latest-pre-release`. Keep `SYNK_CLI_IMAGE` aligned in both workflows. The prerelease tag is mutable; reproducible CLI version pinning remains a follow-up.

Deployment authenticates with `synk login --password`, uploads the artifact with `synk app-bundle upload`, parses its version, then activates it with `synk app-bundle switch`. No deployment is performed by the PR smoke test.

**Public forks:** quality checks and bundle creation need no server secrets. Fork maintainers should configure their own server secrets before pushing to `main`/`dev`, or remove the `deploy` job from `ci.yml` to disable automatic deployment. Never commit credentials.

## Local checks

Use Node 22 (`nvm use` at repository root), then:

```bash
corepack enable
cd app
pnpm install --frozen-lockfile
pnpm run lint
pnpm run format:check
pnpm test
pnpm run validate:forms
pnpm run build
pnpm run zip
```

From the repository root, `./test-deployment.sh` checks the container-based CLI installation and optionally prompts before login. It does not upload or activate a bundle.

## Maintenance and troubleshooting

- Commit `app/pnpm-lock.yaml` with dependency changes. Do not generate an npm lockfile.
- Update `.nvmrc` and `app/package.json` engines together when changing Node versions.
- Change `packageManager` in `app/package.json` when updating pnpm; CI reads it automatically.
- Build failures: run the local checks above. Form sources live in `forms/`, not generated `app/public/forms/`.
- Artifact failures: inspect the build job and confirm `pnpm run zip` created the expected file.
- CLI failures: check the public GHCR image and its support for `synk login --password`.
- Authentication failures: verify the three server secrets. Upload/activation failures require checking server reachability and CLI output.
- Workflow checks can be run with `actionlint`; live GitHub artifact transfer and authenticated deployment still need a GitHub Actions run.
