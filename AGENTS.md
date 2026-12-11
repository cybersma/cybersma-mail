# CyberSMA Mail repository instructions

## Repository identity

- This repository is the independent CyberSMA Mail product: a Cloudflare
  Worker/Vue email service with its own product dashboard and runtime.
- `cybersma-platform` is the separate product-neutral control plane. It owns
  catalog, subscription, license, deployment, lifecycle, usage and audit; it is
  not a container for Mail source code.
- `it-asset` and `pulse-saas` are separate product repositories.
- Read `README.md` and relevant runtime/config docs before changing code. If a
  task crosses the product/control-plane boundary, consult
  `cybersma-platform/docs/CYBERSMA_WORKSPACE.md`.

## Product configuration boundary

Mailbox, forwarding, provider and routing settings belong in the Mail product
dashboard. The Portal may create the deployment and provide the stable Mail
access link, but must not duplicate Mail configuration forms or accept an
arbitrary receiving domain.

## Access and change boundaries

- Verify the current machine's GitHub and Cloudflare access; do not assume
  credentials are portable between machines.
- Never commit or print tokens, `.env`, `.dev.vars`, private keys, customer
  data or generated runtime state.
- A normal GitHub push runs CI and is not itself a production deployment.

## Release synchronization

- The Platform automatically reads the latest non-draft GitHub Release and
  publishes the matching catalog release, including its immutable tag/ref and
  changelog. Use one semantic version across the GitHub tag, Cloudflare
  deployment, `Release & Catalog`, `Dự án SaaS` and Portal Deployments.
- After deployment, verify the Mail health/configuration contract and confirm
  all three Platform views show the same version. A runtime deployment without
  a published catalog release is incomplete.
- Do not modify the platform repository, customer infrastructure or GitHub
  settings unless the task explicitly requests that scope.
