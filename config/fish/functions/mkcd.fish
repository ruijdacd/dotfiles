function mkcd --description 'Create and enter a directory'
    test (count $argv) -eq 1; or return 2
    mkdir -p -- "$argv[1]"; and cd -- "$argv[1]"
end
