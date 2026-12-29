function grm --description 'Review untracked files before removing them'
    test (count $argv) -eq 0; or return 2
    git clean -nd; or return 1
    read -l -P 'Remove untracked files and directories here? Type clean: ' answer; or return 1
    test "$answer" = clean; and git clean -fd
end
