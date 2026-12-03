# Optional GAIK Python bridge (roadmap)

The live demo runs the **TypeScript GAIK-pattern** Extractor + Classifier in `web/src/lib/gaik/`.

To swap in the official open-source package ([gaik](https://pypi.org/project/gaik/) ≥0.12, **Python ≥3.11**):

1. Create a venv with Python 3.11+
2. `pip install gaik python-dotenv`
3. Implement `classify_email.py` using:
   - `gaik.software_components.doc_classifier.DocumentClassifier` for category
   - `gaik` DataExtractor for structured fields (`summary`, `account_no`, `topics`, …)
4. Call it from `POST /api/analyze` when `GAIK_PYTHON_BRIDGE=1`

Class descriptions should be built from `01_reference/routing_list.csv` (see `classifierClassDescriptions()` in the TS port).

This folder is intentionally a stub for hackathon transparency: **planned**, not required to run the demo.
