# 01 · Deploy methods for a static site

MotionGuard is plain files in `public/`, with no build step. All of the methods below work. They differ in whether `netlify.toml` is read.

## Methods (Sourced: Netlify "Create deploys")

| Method | What Netlify says | MotionGuard notes |
|---|---|---|
| **Deploy with Git** (continuous deployment) | "Netlify will run your build command and deploy the result whenever you push to your Git repo." | *Recommended (Design choice).* Leave the build command empty, set publish = `public` (`netlify.toml` sets it). Every push to `main` deploys. |
| **Netlify CLI** | Supports continuous deployment, or manual deploys: "deploy directly to your production site from the command line with `netlify deploy --prod`". `netlify deploy --allow-anonymous` creates a temporary project that you can "claim within one hour". | Use `npx netlify-cli deploy --dir=public` for a draft URL, then `--prod`. *Verify* the CLI flags with `netlify deploy --help` before use; the CLI changes. |
| **Drag and drop** (Netlify Drop) | "Drop a project folder to Netlify Drop for instant deployment, no account required." "If you drop a project without being logged in, Netlify publishes the files as-is." | Drop the **`public/`** folder. `netlify.toml` lives at the repo root and is **not** in that folder, so headers must come from `public/_headers`. This is why both files exist. |
| **API** | "create deploys manually using a file digest or a ZIP file" | Not needed. |

- "When you create a deploy manually without continuous deployment, Netlify does not run a build command." (Sourced) MotionGuard has none, so this does not matter.
- Only files in the **publish directory** are deployed, and its path is relative to the base directory (Sourced: Netlify "Build configuration overview"). Keep `knowledge/`, `docs/` and `tests/` out of `public/`.
- Settings in `netlify.toml` override the same settings in the Netlify UI (Sourced: Netlify "File-based configuration").

## Approval rule

A production deploy is an outward-facing action. Nora deploys only when the orchestrator confirms the user approved it (CLAUDE.md, orchestrator responsibility 8). A draft deploy or Deploy Preview is used first for checks.

## Post-deploy

Run [`../examples/03-verify-headers`](../examples/03-verify-headers/) against the live URL, then the browser checklist in `docs/05` §7. Record the observed output in `../live-checks.md`.

## Sources
- https://docs.netlify.com/deploy/create-deploys/
- https://docs.netlify.com/build/configure-builds/overview/
- https://docs.netlify.com/build/configure-builds/file-based-configuration/
