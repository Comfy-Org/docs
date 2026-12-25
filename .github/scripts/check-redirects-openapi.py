"""Extract operation metadata for local Mintlify endpoint redirects."""
import json
import sys

import yaml

operations = {}
for source in sys.argv[1:]:
    with open(source, encoding="utf-8") as stream:
        paths = yaml.safe_load(stream)["paths"]
    operations[source] = [
        [tag, operation["summary"]]
        for item in paths.values()
        for method, operation in item.items()
        if method in {"get", "put", "post", "delete", "patch", "head", "options", "trace"}
        if operation.get("summary")
        for tag in operation.get("tags", [])
    ]
print(json.dumps(operations))
