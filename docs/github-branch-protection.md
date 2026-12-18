# GitHub branch protection (do this yourself)

Local hooks can be skipped by a determined agent or person. Branch protection on GitHub cannot.
Only the repo owner can set it.

## Steps

1. Open the repo on GitHub, then Settings, then Branches (or Rules, then Rulesets).
2. Add a rule for `main`.
3. Turn on:
   - Require a pull request before merging.
   - Require status checks to pass: select `ci` and `guard`.
   - Block force pushes.
   - Restrict deletion of the branch.
4. Do not give any agent a token that can bypass the rule.

## Note

The agent rules say "work on `main`" for local work. With this protection on, pushes to `main`
go through a pull request, so the owner approves every change before it lands.
