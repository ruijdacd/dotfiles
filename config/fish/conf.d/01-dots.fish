# Keep machine-local variables and credentials out of Git.
for prefix in /opt/homebrew /usr/local
    if test -x $prefix/bin/brew
        fish_add_path -g $prefix/bin $prefix/sbin
        fish_add_path -g $prefix/opt/rustup/bin $prefix/opt/libpq/bin
        break
    end
end
fish_add_path -g ~/.cargo/bin ~/.local/bin
# Prefer Homebrew. Keep standalone tools available without shadowing mise.
fish_add_path -g --append ~/.opencode/bin ~/.vite-plus/bin
set -gx UV_PYTHON_DOWNLOADS never
set -gx VP_NODE_MANAGER no
set -gx VP_PM_MANAGER no
set -gx VP_SELF_SETUP_NO_MODIFY_PATH 1
if command -q zed-preview
    set -gx EDITOR 'zed-preview --wait'
else if command -q zed
    set -gx EDITOR 'zed --wait'
end
# This file runs before the Homebrew vendor hook. Activate mise only once.
set -gx MISE_FISH_AUTO_ACTIVATE 0
if status is-interactive
    if command -q mise; and not functions -q mise
        mise activate fish | source
    end
    set -g fish_greeting
    if command -q zoxide
        # Older Zoxide expects cd.fish on disk. Fish 4 embeds it.
        if not functions -q __zoxide_cd_internal
            functions -c cd __zoxide_cd_internal
        end
        zoxide init --cmd cd fish | source
    end
    if command -q starship
        starship init fish | source
    end
    set -l plugin ~/.local/share/dots/fzf.fish
    if command -q fzf; and test -f $plugin/conf.d/fzf.fish
        set -p fish_function_path $plugin/functions
        set -p fish_complete_path $plugin/completions
        source $plugin/conf.d/fzf.fish
        # Keep the native history pager.
        fzf_configure_bindings --history= --variables=
    end
else if command -q mise
    mise activate fish --shims | source
end
