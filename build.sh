#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build dist
javac --release 17 -encoding UTF-8 -d build src/main/java/*.java
jar cfe dist/app.jar Main -C build .
