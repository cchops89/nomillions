#!/bin/bash
# local http for the site (jupiter works from file:// too, but the harness wants http)
cd "$(dirname "$0")" && python3 -m http.server 8160
