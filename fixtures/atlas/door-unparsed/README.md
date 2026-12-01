# door-unparsed

A repository with one workflow GitHub can run (`ci.yml`) and one it cannot:
`broken.yml` holds the AM-6 repro, an unquoted `run:` line whose colon-space
(`"AM-6 control: this line is unquoted"`) the yaml parser reads as a nested
mapping. Atlas records `broken.yml` as a door with `parseError: true` and
still maps `ci.yml` beside it (core/doors.js, issue #164).
