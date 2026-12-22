# Slug

A command-line tool that turns a title into a URL slug. Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0. With no argument or an empty string it prints `usage: slug TEXT` to stderr and exits 2. With `--json` it prints {"slug":"hello-world"} to stdout. It must run on Node 22 with no runtime dependencies.
