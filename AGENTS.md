# Git Safety Workflow

These rules apply to every AI session and every change in this repository.

## Preserve history and user work

- Run `git status --short --branch` before changing any project file.
- Never discard, overwrite, stash, clean, reset, amend, rebase, or force-push existing work unless the user explicitly requests that exact action.
- Never commit credentials, `.env` files, private keys, service-role keys, SMTP credentials, tokens, dependency folders, caches, or generated build output.
- Never push commits, tags, or branches to a remote unless the user explicitly grants permission for that push.

## Required checkpoint before each task

Before modifying files for a new task:

1. Review `git status --short` and `git diff --stat`.
2. Confirm that no credential or ignored file will be staged.
3. Preserve all current non-ignored work in a checkpoint commit:

   ```powershell
   git add -A
   git diff --cached --check
   git commit -m "checkpoint: before <short task description>"
   ```

4. If the working tree is already clean, create the required checkpoint with:

   ```powershell
   git commit --allow-empty -m "checkpoint: before <short task description>"
   ```

## Required commit after each completed task

After the requested change is complete:

1. Review `git status --short` and `git diff`.
2. Stage only safe, intended files.
3. Commit with a concise description of the completed result, for example:

   ```powershell
   git add -- <file1> <file2>
   git commit -m "fix: correct password recovery redirect handling"
   ```

4. Report the checkpoint commit and completed-change commit hashes to the user.
5. Leave the commits local unless the user explicitly authorizes a remote push.

## Safe restoration

- Prefer `git revert <commit>` for undoing committed changes because it preserves history.
- Use a new branch when inspecting or restoring an older version.
- Treat `git reset --hard`, `git clean`, forced checkout, history rewriting, and force-push as destructive operations requiring explicit user authorization.

## Encoding safety

- Save HTML, CSS, JavaScript, JSON, Markdown, SQL, text, SVG, and XML files as UTF-8 without a byte-order mark.
- Keep `<meta charset="UTF-8">` near the start of every HTML document.
- Run `python scripts/check_utf8.py` before committing changes to web content.
