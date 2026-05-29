# animus-subject-openbrewerydb-breweries

Open Brewery DB breweries subject backend plugin for Animus.

This plugin uses the public Open Brewery DB brewery search and lookup APIs to expose breweries as Animus subjects.

## Usage

```sh
animus plugin install launchapp-dev/animus-subject-openbrewerydb-breweries
```

Optional environment:

- `OPENBREWERYDB_QUERY`: brewery search query, default `san diego`
- `OPENBREWERYDB_API_URL`: API base URL, default `https://api.openbrewerydb.org/v1`
- `OPENBREWERYDB_LOCAL_QUERY`: local post-fetch text filter
- `OPENBREWERYDB_LIMIT`: max breweries from 1 to 100, default `25`

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```
