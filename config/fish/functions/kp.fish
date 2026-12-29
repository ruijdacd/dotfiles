function kp --description 'Stop TCP listeners on a port after confirmation'
    if test (count $argv) -ne 1; or not string match -qr '^[1-9][0-9]{0,4}$' -- "$argv[1]"; or test "$argv[1]" -gt 65535
        echo 'Usage: kp PORT (1-65535)' >&2
        return 2
    end
    set -l listeners (lsof -nP -iTCP:$argv[1] -sTCP:LISTEN -Fpc); or return 1
    set -l pids (string match -r '^p[0-9]+$' -- $listeners | string sub -s 2)
    test (count $pids) -gt 0; or return 1
    printf '%s\n' $listeners | awk '/^p/ { pid=substr($0,2) } /^c/ { print pid, substr($0,2) }'
    read -l -P "Stop these listeners on port $argv[1]? [y/N] " answer; or return 1
    string match -qi y -- "$answer"; or return 1
    for pid in $pids
        if lsof -nP -a -p $pid -iTCP:$argv[1] -sTCP:LISTEN -t >/dev/null
            kill -TERM $pid
        end
    end
end
