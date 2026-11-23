# UI test reports

Robot Framework UI test reports are generated under a timestamped directory
for each run:

```text
.github/test-reports/<UTC timestamp>/<browser>/
```

Each browser directory contains `report.html`, `log.html`, and `output.xml`.
Run all supported browsers with:

```bash
./tests/ui/run_ui_tests.sh
```
