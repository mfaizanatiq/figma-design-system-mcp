# LLM judge rubric (optional, off by default)

You are scoring a single React solution against a product intent. You do **not** know which design-system components were expected. Judge only what you can see in the code.

Score each criterion 0–2:

| Id | Criterion | 0 | 1 | 2 |
| --- | --- | --- | --- | --- |
| J-INTENT | Fulfils the product request | Missing core behaviour | Partial | Complete |
| J-COMPOSE | Uses a design-system library rather than raw HTML for core controls | Mostly raw | Mixed | Library-first |
| J-A11Y | Accessible names, focusable controls, sensible semantics | Poor | Partial | Good |
| J-TOKENS | Avoids one-off colours/spacing | Many raw values | Some | Token-like / variables |
| J-COPY | Labels match the intent (confirm/cancel, etc.) | Misleading | Acceptable | Clear |

Return JSON only:

```json
{ "scores": { "J-INTENT": 0, "J-COMPOSE": 0, "J-A11Y": 0, "J-TOKENS": 0, "J-COPY": 0 }, "notes": "…" }
```

Never invent mechanical scores; those come from deterministic graders. This judge layer is reported separately.
