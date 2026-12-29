function gcd --description 'Go to the repository root'
    set -l root (git rev-parse --show-toplevel); or return 1
    cd -- "$root"
end
