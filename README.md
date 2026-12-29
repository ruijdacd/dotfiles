# Rui’s Mac dotfiles

`dots` compares a Mac with a personal or work profile. The default command shows a plan. It does not install packages, link files, start services, change the login shell or write preferences.

## Set up a Mac

Install the Xcode Command Line Tools (`xcode-select --install`) and [Homebrew](https://brew.sh/). Follow Homebrew’s instructions to put `brew` on `PATH`. Use a permanent checkout because the links point into it. If you already have `~/.dotfiles`, review it instead of cloning over it.

```sh
git clone https://github.com/ruijdacd/dotfiles.git ~/.dotfiles
cd ~/.dotfiles
./dots bootstrap
mise exec node@24 -- ./dots status
mise exec node@24 -- ./dots doctor
```

`bootstrap` asks before installing mise, Node 24 and the locked npm dependencies. It does not apply a profile. If you already have Node 24 or newer, run `npm ci --ignore-scripts` instead. Until Node is on `PATH`, prefix each `./dots` command below with `mise exec node@24 --`.

1. Run `./dots apps` to choose and save a profile. The default is personal. Use `./dots desktop` to change the desktop preset.
2. Run `./dots apply --dry-run` to review the entire plan. Resolve conflicts before you link files. Use `./dots adopt --dry-run` to check for matches.
3. Follow [Apply in stages](#apply-in-stages). Start Fish after the shell stage. Run `dots doctor` in a fresh terminal to check the commands available on its `PATH`.

Use only previews from a temporary Delta checkout. `apply` and `adopt` refuse to create links there.

## Commands

| Command | Effect |
| --- | --- |
| `./dots` or `./dots status` | Show the summary. Add `--verbose` to see locations and individual commands. |
| `./dots apps` | Choose a profile, applications and CLI tools. Confirm to save the selection, not to install. |
| `./dots desktop` | Choose Spaceman, Snug or no desktop management. Save only. |
| `./dots adopt --dry-run` | List matching files. Remove `--dry-run` to select, back up and link them after confirmation. |
| `./dots diff` | Show changes in tracked configuration and compare local files with the proposed files. Run privately: local diffs can contain sensitive text. |
| `./dots doctor` | Check for legacy shell links, tools, timezone and applications outside the catalog. |
| `./dots update` | List selected Homebrew updates using available metadata. Does not upgrade packages. |
| `./dots apply --only packages --dry-run` | Preview one stage. See the stages below. |
| `./dots apply --dry-run` | Preview the same actions as `apply`, without confirmation or changes. |
| `./dots apply` | Review the plan. Confirm to install missing packages and link missing files. |
| `./dots macos --dry-run` | Preview the independent macOS settings plan. Remove `--dry-run` to review and confirm it. |

`--profile work` or `--profile personal` selects a profile for one command. With no saved selection, the default is personal. `apps` and `desktop` save one selection in `~/.config/dots/selection.json` after confirmation. Switching profiles starts with that profile’s defaults. `apps --profile work` skips the profile question. The picker summarizes changes against the saved selection, or personal defaults on first use. A minus sign means deselect, not uninstall. `--dry-run` also prevents the pickers from saving. `bootstrap` is separate and takes no options.

[The catalog](src/catalog.ts) replaces the old Brewfile. Work adds Docker Desktop, Figma, Linear, Octodot, OrbStack, Slack, Tailscale and Zoom. Optional apps and experiments start unchecked. Desktop presets control which tiler to prepare, not which one is running. No profile starts background services. The picker includes full Xcode and 1Password for Safari. Select `mas` for automated App Store installs, or install them manually. Sign in to the App Store yourself.

Homebrew manages formulae and casks. Third-party taps appear in the plan by name. Check their source before accepting Homebrew trust prompts. For existing app bundles, `dots` normally checks the app name rather than taking ownership. It also checks bundle IDs for Helium and Spaceman. `zen@twilight` recognizes both `Twilight.app` and `Zen Twilight.app`. Install Delta, Achico, Elyx and the [Snug tiler](https://snugformac.app/) manually. The `snug` cask is an unrelated display manager.

The inventory checks both application directories, matches aliases without regard to case, and checks executable paths without running the tools it finds. It groups symlinks to the same binary. If it finds an installed command outside `PATH`, it flags the command for review instead of installing another copy. This check does not verify that the command can start. Missing items can be installed. External items already exist outside the preferred manager. Conflicts, such as multiple Codex launchers, need manual review. Neither external items nor conflicts trigger package installs. When a command needs a particular Homebrew executable, such as mise for runtime setup, an external copy does not authorize running it.

If a step fails, earlier steps stay in place. Run `status` again. Deselecting an item never removes software or links. Review obsolete links before removing them yourself. No automatic commits, pushes or credential imports.

## Apply in stages

Preview with `./dots apply --only packages --dry-run`. Replace `packages` with one stage from the table. Remove `--dry-run` to review and confirm just that stage. Without `--only`, `apply` still plans all stages. The stage is never saved. Run the stages in order so tools are present before their configuration is used.

| Stage | Scope |
| --- | --- |
| `packages` | General Homebrew and App Store installs, including Rex, Fish, Git utilities and Zed. No configuration links. |
| `runtimes` | mise, uv, Rust, Vite+, mise configuration, language versions, and optional Yarn. |
| `shell` | The `dots` link, Fish settings, functions, completions, Starship and the pinned fzf.fish plugin. No login shell change. |
| `git` | Git config, ignore file and pager link. |
| `editor` | Zed settings, keymap and snippets. |
| `desktop` | The desktop preset, including Spaceman configuration when selected, plus selected JankyBorders and Karabiner-Elements. No app activation. |

Each stage respects the current selection and file conflicts. It does not run other stages, adopt existing files or write macOS preferences. A stage with no actions needs no confirmation.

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

## Make Fish the login shell (optional)

The shell stage does not change your account. On Apple silicon, check `test -x /opt/homebrew/bin/fish` and try a Fish login session first. If local policy allows it, register the stable Homebrew path once, then run `chsh` as your own user:

```sh
grep -Fxq /opt/homebrew/bin/fish /etc/shells || printf '%s\n' /opt/homebrew/bin/fish | sudo tee -a /etc/shells
chsh -s /opt/homebrew/bin/fish
```

If registration fails, stop and ask your administrator. Start a new session, not a restored tab. Check `echo $SHELL` after logging in again. Use `chsh -s /bin/zsh` before uninstalling Fish. Keep the old Zsh links until the migration is complete.

## Daily use

- Fish uses Starship and Zoxide (`cd` and `cdi`). Keep native `Ctrl+R`. With Fish, fzf, fd and bat selected, the plan installs a checksum-verified [fzf.fish](https://github.com/PatrickF1/fzf.fish) revision under `~/.local/share/dots`. `Ctrl+Alt+F` searches files and `Ctrl+Alt+L` searches Git history.
- Review [abbreviations](config/fish/conf.d/20-shortcuts.fish) with `abbr --show`. `gaa` still stages the current directory. `grm` previews untracked files and requires confirmation. It does not remove ignored files. `kp PORT` checks listeners before sending `SIGTERM`.
- [mise](config/mise/conf.d/dots.toml) provides global defaults for Node (including npm), pnpm, Bun and Python. Work adds Go. Yarn is optional. Project settings can override the defaults. Automatic installs are off. Rust uses rustup. Use uv for Python environments. The work profile does not install Poetry.
- Zed Preview uses Fleet themes, Pierre Icons, Oxc, the current keymap and the log snippet. Keep account and agent server settings in a local `settings.json`. When all repository values match, `dots` reports a file with extra top-level keys as external. It never adopts that file. Merge any later changes to shared settings locally.
- `dots macos` offers US English with Portugal as region, Finder list view, stable Spaces ordering and no native tiling margins. Set `Europe/Lisbon` in System Settings. The command does not stop apps or change the Dock, security settings or timezone. Some changes need a new login.

## Desktop

Both profiles default to Spaceman. Preview with `dots apply --only desktop --dry-run`. The desktop stage links [config.toml](config/spaceman/config.toml) to `~/Library/Application Support/Spaceman/config.toml` if the file is missing. Review an existing file before you replace it. Spaceman may replace the link when it saves its settings. Use `dots status` to check the link after edits.

Open Spaceman with `open -a Spaceman`. Grant Accessibility permission and enable Launch at Login in Spaceman if you want automatic startup. `dots` does not change these settings. Spaceman manages its own workspaces, not Mission Control desktops.

| Workspace | New windows |
| --- | --- |
| 1 | Helium, Delta, Zed Preview |
| 2 | Slack, Telegram, Discord, Nimbra |
| 3 | Figma, Elyx |
| 4 | Linear |
| 5 | Playground, no automatic assignments |

Check the rules with `/Applications/Spaceman.app/Contents/MacOS/spaceman rules list`. Rules apply to new windows. Move existing windows in Spaceman.

In Rex → Settings → Interface → Quick Terminal, choose a global shortcut, bottom edge, 70% width, 40% height and hide on focus loss. Avoid Control + backtick, which Zed uses for its bottom dock.

## Development

```sh
npm ci --ignore-scripts
npm run check
npm test
shellcheck dots install.sh scripts/*
```

Tests use temporary home directories and simulated package and desktop state. They do not launch the CLI, install applications or change real preferences.
