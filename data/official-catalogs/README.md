# Official Catalog Source Cache

This directory is the local cache for official chain catalog source files used to
build the operational product catalog.

It is not an experiment surface. Use this layout for every chain:

```text
data/official-catalogs/<chain-key>/<file-family>/snapshot-YYYY-MM-DD/
```

Current chain keys:

- `rami-levy`

File families should describe the upstream file type, for example `pricefull`.
The raw source files are ignored by git because they are downloadable/rebuildable
inputs. Durable import evidence and summaries belong under `docs/data/`, and the
runtime lookup surface is the local or production database.
