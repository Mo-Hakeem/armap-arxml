# ArmMap — AUTOSAR ARXML Analyzer

Custom editor + commands for AUTOSAR `.arxml` files (idea #1).

- Open `.arxml` → **ArmMap Analyzer**: ECUC module tree with containers/params,
  ADMIN-DATA summary, element histogram, validation warnings
- `ArmMap: Semantic Diff` — added/removed/changed by SHORT-NAME fingerprint
- `ArmMap: Validate` — duplicate names, params without VALUE
- `ArmMap: Query` — find element by SHORT-NAME/tag

CLI twin: `tools/arxml/arxml_tool.py`. Test: `npm test`.
