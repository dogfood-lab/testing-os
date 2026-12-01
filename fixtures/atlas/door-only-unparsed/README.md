# door-only-unparsed

A repository whose only code is C#, which Atlas does not parse (see
fixtures/atlas/door-only-tests): the map holds no code-reading doors, only
the workflow door `.github/workflows/broken.yml`, which does not parse (the
AM-6 repro). A door-only map still records `parseError: true` and
`parseErrorLine` on it, and `atlas check` still gives the `ATLAS_DOOR_UNPARSED`
notice (issue #164).
