# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | Yes |

## Reporting a problem

Please **don't** open a public issue for a security problem.

Report it privately through GitHub: the **Security** tab of this repository → **Report a vulnerability**. If that isn't available, email **info.brok3n@gmail.com** with "Graffiti security" in the subject.

Please include:

- what the problem is and what someone could do with it,
- the steps to reproduce it, and
- which hosting you used (Node.js or Cloudflare) and the Graffiti version.

Don't include real owner keys, databases or visitors' posts. A test wall is enough.

We're a small independent studio. We aim to reply within 7 days and to fix confirmed problems as soon as we can. We'll credit you in the release notes unless you'd rather not be named.

## Keeping your own wall safe

- Set a long random owner key (`ADMIN_TOKEN` on Cloudflare, `GRAFFITI_ADMIN_TOKEN` on Node.js) and never commit it.
- Serve your wall over HTTPS.
- Keep `GRAFFITI_EMBED_ORIGINS` to the exact websites you own.
- Keep database files and backups private and out of Git.
- Watch this repository's releases for security fixes.
