# Preview: what the planned build will actually produce

Each block is one confirmed example rendered with the exact output shapes the plan pins (text, JSON, screens as text). Write ok, or what's wrong in your own words. Anything that isn't ok goes back into the loop as a choice.

Then run: npm run plan -- --apply --dir docs\workflow-test\tool-runs\real-sample\run-clean

## E1 (normal) Turn a title into a slug

```
$ slug "Hello, World!"
hello-world
```

Answer: ok

## E2 (edge) Turn a title into a slug

```
$ slug "  Many   spaces -- and_symbols__here  "
many-spaces-and-symbols-here
```

Answer: ok

## E3 (edge) Turn a title into a slug

```
$ slug "!!"
```

Answer: ok

## E4 (normal) Print the slug as JSON

```
$ slug --json "Hello, World!"
{"slug":"hello-world"}
```

Answer: ok

## E5 (normal) Print the slug as JSON

```
$ slug "Hello, World!" --json
{"slug":"hello-world"}
```

Answer: ok

## E6 (edge) Print the slug as JSON

```
$ slug --json "!!"
{"slug":""}
```

Answer: ok

## E7 (error) Reject missing or empty input

```
$ slug
usage: slug TEXT
(exit 2, stderr)
```

Answer: ok

## E8 (error) Reject missing or empty input

```
$ slug ""
usage: slug TEXT
(exit 2, stderr)
```

Answer: ok

## E9 (error) Reject missing or empty input

```
$ slug --json
usage: slug TEXT
(exit 2, stderr)
```

Answer: ok
