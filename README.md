# Rui’s Mac dotfiles

`dots` compares a Mac with a personal or work profile. The default command shows a plan. It does not install packages, link files, start services, change the login shell or write preferences.

## First review

Keep the checkout at a permanent path, such as `~/.dotfiles`. Links point to this checkout. `apply` and `adopt` refuse to create links from a Delta worktree. Preview from there with `--dry-run`.

With Node 24 or newer and the locked dependencies available, start here:

```sh
./dots status --profile work
./dots doctor --profile work
```

On a new Mac, install the Xcode Command Line Tools (`xcode-select --install`) and [Homebrew](https://brew.sh/) first. Make sure `brew` is on `PATH`. `./dots bootstrap` asks before preparing mise, Node 24 and local npm dependencies. It does not apply a profile. If Node is not yet on `PATH`, use `mise exec node@24 -- ./dots status`.

## Commands

| Command | Effect |
| --- | --- |
| `./dots` or `./dots status` | Show the summary. Add `--verbose` to see locations and individual commands. |
| `./dots apps` | Choose a profile, applications and CLI tools. Confirm to save the selection, not to install. |
| `./dots desktop` | Choose Spaceman, Dinky + SketchyBar, Snug or no desktop management. Save only. |
| `./dots adopt --dry-run` | List matching files. Remove `--dry-run` to select, back up and link them after confirmation. |
| `./dots diff` | Show changes in tracked configuration and compare local files with the proposed files. Run privately: local diffs can contain sensitive text. |
| `./dots doctor` | Check for legacy shell links, tools, timezone and applications outside the catalog. |
| `./dots update` | List selected Homebrew updates using available metadata. Does not upgrade packages. |
| `./dots apply --dry-run` | Preview the same actions as `apply`, without confirmation or changes. |
| `./dots apply` | Review the plan. Confirm to install missing packages and link missing files. |
| `./dots macos --dry-run` | Preview the independent macOS settings plan. Remove `--dry-run` to review and confirm it. |

`--profile work` or `--profile personal` selects a profile for one command. With no saved selection, the default is personal. `apps` and `desktop` save one selection in `~/.config/dots/selection.json` after confirmation. Switching profiles starts with that profile’s defaults. `--dry-run` also prevents the pickers from saving. `bootstrap` is separate and takes no options.

[The catalog](src/catalog.ts) replaces the old Brewfile. Work adds Docker Desktop, Figma, Linear, Octodot, OrbStack, Slack, Tailscale and Zoom. Optional apps and experiments start unchecked. Desktop presets control which tiler to prepare, not which one is running. No profile starts background services. The picker includes full Xcode and 1Password for Safari. Select `mas` for automated App Store installs, or install them manually. Sign in to the App Store yourself.

Homebrew manages formulae and casks. Third-party taps appear in the plan by name. Check their source before accepting Homebrew trust prompts. For existing app bundles, `dots` normally checks the app name rather than taking ownership. It also checks bundle IDs for Helium and Spaceman. `zen@twilight` recognizes both `Twilight.app` and `Zen Twilight.app`. Install Delta, Achico, Elyx and the [Snug tiler](https://snugformac.app/) manually. The `snug` cask is an unrelated display manager.

The inventory checks both application directories, matches aliases without regard to case, and checks executable paths without running the tools it finds. It groups symlinks to the same binary. Missing items can be installed. External items already exist outside the preferred manager. Conflicts, such as multiple Codex launchers, need manual review. Neither external items nor conflicts trigger package installs. When a command needs a particular Homebrew executable, such as mise for runtime setup, an external copy does not authorize running it.

If a step fails, earlier steps stay in place. Run `status` again. Deselecting an item never removes software or links. Review obsolete links before removing them yourself. No automatic commits, pushes or credential imports.

## Migration from the old setup

1. **Keep the old checkout.** `~/.zshrc` and `~/.zprofile` may still link into `~/.mac-setup`. Review its uncommitted edits. Rotate any real credentials previously committed. Deleting the repository is not a substitute for revocation.
2. **Review files before linking.** `apply` skips existing files, unrelated or broken links and symlinked parent directories. Review `diff` privately. Merge only portable preferences. Use `adopt --dry-run` to check for matching regular files. For different files, keep them local or merge and back them up manually. Do not bulk-copy shell profiles, agent settings, browser data or keychains.
3. **Keep secrets local.** Use 1Password for sensitive values. Put machine-only Fish settings in `~/.config/fish/conf.d/90-local.fish`. Keep Git identity and signing in `~/.gitconfig`. Git also reads `~/.config/git/config`. Its pager uses the `git-delta` keg directly to avoid confusion with the Delta app CLI. Review `git status` before committing edits through symlinks, especially Zed settings.
4. **Try Fish without changing the login shell.** Open Fish in Rex. Check `type -a node npm pnpm bun python go`, `mise ls --global`, `git config --list --show-origin` and a few projects before retiring Volta or pyenv. Check any `~/.zshenv` setup and stale Fish snippets separately. Do not delete the old checkout until both Zsh links are independent and you have a working fallback shell.
5. **Migrate Vite+ separately if already installed.** Use the [official migration steps](https://viteplus.dev/guide/homebrew#switch-an-existing-installation), then run `vp env off` to prefer mise. Check `vp env current`. Do not run `vp implode`. For a fresh installation the plan includes `vp env off`.
6. **Protect database data.** If Homebrew’s PostgreSQL 13 data directory exists, the planner skips PostgreSQL 19 installation. Back up data, check extension compatibility and test a restore separately. Nothing in `dots` migrates data.

## Adopt matching configuration

`./dots adopt --profile work --dry-run` previews matching files only. `apply` never adopts files. `adopt` checks exact bytes for ordinary files and compares parsed values for Zed JSON. It accepts comments, trailing commas and formatting differences, but rejects malformed JSON, duplicate keys, changed values and extra local settings. It never follows other symlinks or copies local settings into Git.

Without `--dry-run`, select the matches and confirm. Each original moves to a unique private directory under `~/.local/state/dots/backups/` before linking. The CLI prints its path. The backup retains the original formatting, comments and permissions. If linking fails, `dots` attempts to restore the file without overwriting anything. To undo an adoption, verify that the destination still links to this checkout, remove only that link and move the reported backup back into place.

## Daily use

- Fish uses Starship and Zoxide (`cd` and `cdi`). Keep native `Ctrl+R`. With Fish, fzf, fd and bat selected, the plan installs a checksum-verified [fzf.fish](https://github.com/PatrickF1/fzf.fish) revision under `~/.local/share/dots`. `Ctrl+Alt+F` searches files and `Ctrl+Alt+L` searches Git history.
- Review [abbreviations](config/fish/conf.d/20-shortcuts.fish) with `abbr --show`. `gaa` still stages the current directory. `grm` previews untracked files and requires confirmation. It does not remove ignored files. `kp PORT` checks listeners before sending `SIGTERM`.
- [mise](config/mise/conf.d/dots.toml) provides global defaults for Node (including npm), pnpm, Bun and Python. Work adds Go. Yarn is optional. Project settings can override the defaults. Automatic installs are off. Rust uses rustup. uv handles Python environments and installs Poetry for work if there is no existing Poetry command in the usual locations.
- Zed Preview uses Fleet themes, Pierre Icons, Oxc, the current keymap and the log snippet. The repository excludes account and agent server settings.
- `dots macos` offers US English with Portugal as region, Finder list view, stable Spaces ordering and no native tiling margins. Set `Europe/Lisbon` in System Settings. The command does not stop apps or change the Dock, security settings or timezone. Some changes need a new login.

## Desktop experiment

Keep Spaceman as the baseline. Selecting Dinky prepares the [Dinky config](config/dinky/dinky.toml), [SketchyBar scripts](config/sketchybar/) and app font. These are not activated by `dots`.

1. Pause Spaceman and stop any separate border utility before opening Dinky. Grant Accessibility access yourself. Use `dinky doctor` to check for conflicts.
2. Enable **Displays have separate Spaces**. For the 32 pt floating bar, set the native menu bar to auto-hide. Start `sketchybar` in the foreground first. Quit it with `Ctrl+C`. To revert, quit Dinky, restore the menu bar and resume Spaceman.
3. Use `Option+1` through `Option+5` for development, communication, design, planning and playground. Add Shift to move a window. Focus with `Option+H/J/K/L`. `Option+F` toggles workspace fullscreen. `Option+Shift+F` toggles floating.
4. Open **Helium, Delta, Zed**, in that order, on workspace 1. Dinky 0.35 gives the first window 60% on the left. If necessary, focus Helium and press `Option+M` to swap it into that position. Focus Delta above Zed and press `Option+=` once to add 69 points for approximately 55/45 at 2560 × 1440. `Option+-` reverses it. The stack starts even. The built-in display uses scrolling columns instead.
5. In Rex → Settings → Interface → Quick Terminal, choose a global shortcut, bottom edge, 70% width, 40% height and hide on focus loss. Avoid Control + backtick, which Zed uses for its bottom dock.

The hybrid workspace group shows numbers with icons only on the active workspace. The other islands show system status and the clock. Window titles stay private. The default rules leave browsers where opened and float Rex. Test the desktop before enabling any login items.

## Development

```sh
npm ci --ignore-scripts
npm run check
npm test
shellcheck dots install.sh scripts/* config/sketchybar/*
```

Tests use temporary home directories and simulated package and desktop state. They do not launch the CLI, install applications or change real preferences.
