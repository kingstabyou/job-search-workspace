"""Bridge between the bun CLI and python-jobspy.

Usage: python -I bridge.py '<json options>'

Reads one JSON object of options from argv[1], calls jobspy.scrape_jobs, and
prints {"results": [...]} to stdout with NaN values turned into null. Errors go
to stderr as {"error": ..., "code": ...} with exit code 1, matching the
portal-skill contract.
"""

import json
import math
import sys


def fail(message, code):
    sys.stderr.write(json.dumps({"error": message, "code": code}) + "\n")
    sys.exit(1)


def clean(value):
    if value is None:
        return None
    if isinstance(value, float) and math.isnan(value):
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    text = str(value) if not isinstance(value, (int, float, bool, str)) else value
    if isinstance(text, str) and text.lower() in ("nan", "none", ""):
        return None
    return text


def main():
    if len(sys.argv) < 2:
        fail("bridge.py needs a JSON options argument", "BAD_ARG")
    try:
        opts = json.loads(sys.argv[1])
    except json.JSONDecodeError as exc:
        fail(f"invalid options JSON: {exc}", "BAD_ARG")

    try:
        from jobspy import scrape_jobs
    except ImportError:
        fail("python-jobspy is not installed in this Python environment", "MISSING_DEPENDENCY")

    kwargs = {
        "site_name": opts.get("sites", ["indeed", "glassdoor"]),
        "search_term": opts["query"],
        "location": opts.get("location") or opts["country"],
        "results_wanted": int(opts.get("limit", 20)),
        "country_indeed": opts["country"],
        "description_format": "markdown",
        "verbose": 0,
    }
    if opts.get("hours_old"):
        kwargs["hours_old"] = int(opts["hours_old"])
    if opts.get("is_remote"):
        kwargs["is_remote"] = True
    if opts.get("job_type"):
        kwargs["job_type"] = opts["job_type"]
    if opts.get("fetch_description"):
        kwargs["fetch_description"] = True

    try:
        df = scrape_jobs(**kwargs)
    except Exception as exc:  # jobspy raises plain exceptions on blocks and bad args
        fail(f"{type(exc).__name__}: {exc}", "SEARCH_FAILED")

    rows = [{k: clean(v) for k, v in rec.items()} for rec in df.to_dict(orient="records")]
    # Write UTF-8 bytes: the Windows console codec (cp1252) can't encode characters such as
    # U+202F, and the CLI runs Python with -I, which ignores PYTHONIOENCODING.
    sys.stdout.buffer.write(json.dumps({"results": rows}, ensure_ascii=False).encode("utf-8"))
    sys.stdout.flush()


if __name__ == "__main__":
    main()
