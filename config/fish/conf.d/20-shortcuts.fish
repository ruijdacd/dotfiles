status is-interactive; or return

abbr -a g git
abbr -a gst git status
abbr -a ga git add
abbr -a gaa git add .
abbr -a gc git commit
abbr -a gca git commit --amend
abbr -a gcm --set-cursor 'git commit -m "%"'
abbr -a gl git pull
abbr -a gp git push
abbr -a gr git reset
abbr -a gm git merge
abbr -a gs git switch
abbr -a gsc git switch -c
abbr -a gb git branch
abbr -a gd git diff
abbr -a gds git diff --staged
abbr -a gf git fetch
abbr -a gfa git fetch --all --prune
abbr -a glg git log --oneline --graph --decorate
abbr -a grb git rebase
abbr -a grbc git rebase --continue
abbr -a grba git rebase --abort
abbr -a gsh git stash
abbr -a gsp git stash pop
abbr -a gwt git worktree
abbr -a gwl git worktree list
command -q gitui; and abbr -a gui gitui
command -q lazygit; and abbr -a lg lazygit

abbr -a pr gh pr view --web
abbr -a prc gh pr create
abbr -a prco gh pr checkout
abbr -a prl gh pr list
abbr -a prs gh pr status
abbr -a prch gh pr checks
abbr -a prd gh pr diff
abbr -a repo gh repo view --web

abbr -a ni npm install
abbr -a nid npm install --save-dev
abbr -a nig npm install --global
abbr -a nrm npm uninstall
abbr -a nup npm update
abbr -a nr npm run
abbr -a ngv npm --no-git-tag-version version

abbr -a p pnpm
abbr -a pi pnpm install
abbr -a pa pnpm add
abbr -a pad pnpm add -D
abbr -a par pnpm add --save-peer
abbr -a paw pnpm add --workspace-root
abbr -a pawd pnpm add -D --workspace-root
abbr -a pag pnpm add -g
abbr -a pup pnpm up
abbr -a prm pnpm rm
abbr -a plk pnpm link
abbr -a pulk pnpm unlink
abbr -a pls pnpm ls
abbr -a px pnpm dlx
abbr -a pd pnpm dev
abbr -a pb pnpm build
abbr -a pt pnpm test
abbr -a pl pnpm lint
abbr -a pf pnpm --filter
abbr -a pe pnpm exec
abbr -a pwhy pnpm why
abbr -a po pnpm outdated

abbr -a b bun
abbr -a br bun run
abbr -a bi bun install
abbr -a ba bun add
abbr -a bad bun add -d
abbr -a bag bun add --global
abbr -a brm bun remove
abbr -a bup bun update
abbr -a blk bun link
abbr -a bx bun x
abbr -a bd bun run dev
abbr -a bb bun run build
abbr -a bt bun test
abbr -a bl bun run lint
abbr -a bo bun outdated

abbr -a l eza
abbr -a ll eza -l
abbr -a la eza -la
abbr -a lt eza --tree --level=2
abbr -a .. cd ..
abbr -a ... cd ../..
abbr -a .... cd ../../..
abbr -a projects 'cd ~/Projects'
abbr -a o open
abbr -a oo open .
abbr -a reload 'exec fish'
abbr -a ports 'lsof -nP -iTCP -sTCP:LISTEN'
abbr -a serve 'python3 -m http.server --bind 127.0.0.1'
abbr -a dotsdir 'cd (path dirname (path resolve ~/.local/bin/dots))'
set -l editor zed-preview
command -q zed-preview; or set editor zed
abbr -a z $editor
abbr -a zz $editor .
abbr -a fishconfig "$editor ~/.config/fish"
abbr -a dotsconfig "$editor (path dirname (path resolve ~/.local/bin/dots))"
