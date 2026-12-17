# Releasing (maintainers)

1. Check the working copy holds no private files: `git status` and `git ls-files`. No `.env`, `.dev.vars`, databases, backups or real Cloudflare IDs.
2. Check `wrangler.jsonc` still has the placeholder database ID `00000000-0000-4000-8000-000000000000`.
3. Run `npm test`, then `npm ci && npm run build && npx wrangler deploy --dry-run --outdir dist`.
4. Update the version in `package.json` and add a section to `CHANGELOG.md`.
5. Commit, tag (`git tag v1.2.3`) and push with tags. Wait for the Tests workflow to pass.
6. On GitHub: **Releases → Draft a new release**, pick the tag, paste the changelog section, publish.
7. After a release that changes the Cloudflare setup, test the Deploy to Cloudflare button with a fresh Cloudflare account or a new Worker name.
