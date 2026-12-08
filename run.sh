#!/bin/sh
cd "$(dirname "$0")"
if [ -x .venv/bin/python ]; then export FOLIO_PYTHON="$PWD/.venv/bin/python"; fi
exec java -jar dist/app.jar
