# CI/CD Pipeline Documentation

This document describes the Continuous Integration and Continuous Deployment (CI/CD) pipeline for the AnthroCollect.

## Overview

The CI/CD pipeline consists of three GitHub Actions workflows that automate code quality checks, application building, and deployment to the demo server. CI runs on every push and pull request to `main` and `dev`; it includes a **validate deploy pipeline** job so that when a PR passes, the same bundle and `synk` install path used for deployment are already validated—reducing deploy failures after merge.

## Workflows

### 1. CI Workflow (`.github/workflows/ci.yml`)

**Trigger:** Runs on push and pull requests to `main` and `dev` branches.

**Purpose:** Ensures code quality, buildability, and deploy-pipeline readiness before merging. When CI passes on a PR, the same build and `synk` install path used for deployment are validated.

**Jobs:**

- **Lint Job**
  - Runs ESLint to check code quality
  - Validates code formatting with Prettier
  - Uses Node.js 18 with npm caching for faster execution

- **Build Job**
  - Calls the reusable `build-app.yml` workflow
  - Validates form schemas, builds the application, and creates a versioned zip bundle

- **Validate deploy pipeline Job**
  - Runs after Build; ensures the deployment path is valid before merge
  - Pulls `synk` from the [ODE GHCR image](https://github.com/OpenDataEnsemble/ode/pkgs/container/synkronus-cli) (`SYNK_CLI_IMAGE` in workflow env)
  - Downloads the app-bundle artifact from the build job
  - Verifies the zip bundle exists and is valid
  - Does not run the actual deploy (no secrets); when this job passes, the bundle and CLI install path are ready for deployment on merge

### 2. Build Workflow (`.github/workflows/build-app.yml`)

**Trigger:** Called as a reusable workflow from other workflows.

**Purpose:** Centralized build process that validates, builds, and packages the application.

**Steps:**

1. **Setup:** Checks out code and configures Node.js 18 with npm caching
2. **Dependencies:** Installs npm dependencies using `npm ci` for reproducible builds
3. **Validation:** Validates all form schemas (`schema.json` and `ui.json`) in the `forms/` directory
4. **Build:** Compiles the React application using Vite
5. **Verification:** Confirms build output exists in `app-bundles/app/`
6. **Packaging:** Creates a versioned zip bundle containing the built app and forms
7. **Artifact Upload:** Uploads the zip bundle as a GitHub Actions artifact (retention: 1 day)

**Output:** Provides the zip bundle path as a workflow output for use in dependent workflows.

### 3. Deploy Workflow (`.github/workflows/deploy-demo.yml`)

**Trigger:** Runs on push to `main` or `demo` branches.

**Purpose:** Automatically deploys the application to the demo server after successful build.

**Jobs:**

- **Build Job:** Calls the reusable `build-app.yml` workflow to create the app bundle

- **Deploy Job:** Executes the deployment process
  1. **Install synk:** Pulls the ODE GHCR image (`SYNK_CLI_IMAGE`, default `latest-pre-release`)
  2. **Artifact Download:** Downloads the zip bundle artifact from the build job
  3. **Bundle Verification:** Confirms the zip file exists and is valid
  4. **Authentication:** `synk login -u … --password …`
  5. **Upload:** Uploads the app bundle using `synk app-bundle upload`
  6. **Activation:** `synk app-bundle switch <version>` (version parsed from upload output)
  7. **Verification:** Optionally checks deployment status
  8. **Summary:** Displays deployment completion details

**Key Implementation Details:**

- **CLI image:** Set `SYNK_CLI_IMAGE` in `.github/workflows/ci.yml` and `deploy-demo.yml` (see [synkronus-cli package](https://github.com/OpenDataEnsemble/ode/pkgs/container/synkronus-cli))
- **Configuration File:** YAML config stores API URL and auth token between commands in the same job
- **Secrets:** Requires the following GitHub Secrets:
  - `DEV_SYNK_URI`: Synkronus server API URL
  - `DEV_SYNK_ADMIN`: Synkronus username
  - `DEV_SYNK_PASSWORD`: Synkronus password

## Workflow Dependencies

```
┌─────────────────────────────────┐
│           CI.yml                 │
│                                  │
│  ┌────────┐                      │
│  │  Lint  │                      │
│  └────────┘                      │
│  ┌────────┐                      │
│  │ Build  │─┼──┐                 │
│  └────────┘ │  │                 │
│  ┌────────────────────────────┐ │
│  │ Validate deploy pipeline   │ │
│  │ (needs: Build)             │─┼──┐
│  └────────────────────────────┘ │  │
└─────────────────────────────────┘  │
                                     │
                                     ▼
                             ┌───────────────┐
                             │ build-app.yml │
                             │ (reusable)    │
                             └───────────────┘
                                     │
                                     │
┌────────────────────────────────────┴──────┐
│            deploy-demo.yml                  │
│                                            │
│  ┌──────────┐  ┌────────────────────────────┐ │
│  │  Build   │─▶│ Deploy (synk upload/switch)  │ │
│  └──────────┘  └────────────────────────────┘ │
└────────────────────────────────────────────┘
```

## Branch Strategy

- **`main` branch:** Production deployments
  - Triggers CI workflow on push/PR
  - Triggers deployment workflow on push

- **`dev` branch:** Development testing
  - Triggers CI workflow on push/PR
  - Does not trigger deployment

- **`demo` branch:** Demo server testing
  - Triggers deployment workflow on push
  - Allows testing deployments before merging to `main`

## Artifacts

- **App Bundle:** Versioned zip file (e.g., `bundle-v1.0.6.zip`) containing:
  - Built React application (`app/`)
  - Form schemas and UI definitions (`forms/`)
  - Required configuration files

- **Retention:** Artifacts are retained for 1 day to minimize storage usage while allowing deployment jobs to access them.

## Local Testing

To test the CI/CD process locally:

1. **Build and validate:**
   ```bash
   cd app
   npm ci
   npm run validate:forms
   npm run build
   npm run zip
   ```

2. **Test deployment script:**
   ```bash
   # From project root
   ./test-deployment.sh
   ```

## Troubleshooting

### Build Failures

- **Form validation errors:** Check form schemas in `forms/` directory using `npm run validate:forms`
- **Build errors:** Verify all dependencies are installed and Node.js version matches (18.x)
- **Zip creation errors:** Ensure `app-bundles/app/` exists after build

### Deployment Failures

- **Authentication errors:** Verify GitHub Secrets (`DEV_SYNK_URI`, `DEV_SYNK_ADMIN`, `DEV_SYNK_PASSWORD`) are correctly configured
- **Upload errors:** Check network connectivity and server availability
- **Activation errors:** Verify the uploaded bundle version exists on the server; the workflow parses the version from the upload output and runs `synk app-bundle switch <version>`

### Common Issues

- **Artifact not found:** Ensure the build job completes successfully before deployment (or before the validate-deploy-pipeline job in CI)
- **synk install failures:** Check that `docker pull` of `SYNK_CLI_IMAGE` succeeds (public [GHCR package](https://github.com/OpenDataEnsemble/ode/pkgs/container/synkronus-cli))
- **Login failures:** Image must include `synk login --password`; use `latest-pre-release` or a newer tag

## Security Considerations

- All sensitive credentials are stored as GitHub Secrets and never exposed in logs
- Use `synk login --password` with secrets in CI; avoid echoing passwords in workflow scripts
- Artifacts are automatically cleaned up after 1 day to minimize exposure

## Maintenance

- **Updating Node.js version:** Update `node-version` in all workflow files
- **Adding new validation steps:** Add steps to `build-app.yml` before the build step
- **Validate deploy pipeline:** The job in `ci.yml` (pull synk image, download artifact, verify zip) mirrors what deploy uses; keep `SYNK_CLI_IMAGE` in sync across workflows
- **Modifying deployment process:** Update the deploy job in `deploy-demo.yml`
- **Changing branch triggers:** Modify the `on:` section in respective workflow files

