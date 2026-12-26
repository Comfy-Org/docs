"""Extract operation metadata for local Mintlify endpoint redirects."""
import json
import sys

import yaml

METHODS = {"get", "put", "post", "delete", "patch", "head", "options", "trace"}


def rows(source):
    with open(source, encoding="utf-8") as stream:
        paths = yaml.safe_load(stream)["paths"]
    for path, item in paths.items():
        for method, operation in item.items():
            if method not in METHODS or operation.get("x-excluded"):
                continue
            label = f"{source}: {method.upper()} {path}"
            tags = operation.get("tags", [])
            if not isinstance(tags, list) or not all(isinstance(tag, str) for tag in tags):
                sys.exit(f"{label}: tags must be a list of strings. Quote YAML scalars.")
            summary = operation.get("summary", "")
            if not isinstance(summary, str):
                sys.exit(f"{label}: summary must be a string. Quote YAML scalars.")
            href = operation.get("x-mint", {}).get("href", "")
            if not isinstance(href, str):
                sys.exit(f"{label}: x-mint.href must be a string.")
            yield [tags[0] if tags else "", summary, method, path, href]


print(json.dumps({source: list(rows(source)) for source in sys.argv[1:]}))
