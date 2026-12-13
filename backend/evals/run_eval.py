"""Offline eval against the golden dataset (no database needed).

    make eval

Reports per-case ROUGE-1/ROUGE-L vs. the reference, guardrail pass rate, and latency.
ROUGE only measures overlap; for open-ended replies the more useful gates are the
guardrail pass rate and a rubric judged by humans or an LLM judge (next step).
BERTScore can be added with `bert-score` (pulls in torch, so kept out of the image).
"""

import json
import statistics
import sys
from pathlib import Path

from rouge_score import rouge_scorer

from app.pipeline import guardrails, llm, moderation, personas, pii

DATA = Path(__file__).parent / "data" / "golden.jsonl"
CONTEXT = {"contact_channel": "info@demo-baeckerei.de", "sign_off": "Ihr Team der Demo Bäckerei"}


def main() -> int:
    scorer = rouge_scorer.RougeScorer(["rouge1", "rougeL"], use_stemmer=False)
    persona = personas.get_persona("store_manager")
    system = personas.build_system_prompt(persona, "Demo Bäckerei", CONTEXT)
    rows, passed, latencies = [], 0, []

    for line in DATA.read_text().splitlines():
        case = json.loads(line)
        if (
            moderation.moderate(case["comment"], case["star_rating"]).route
            is not moderation.Route.llm
        ):
            rows.append((case["id"], "routed", 0, 0))
            continue
        s = pii.sanitize(case["comment"], case["reviewer"])
        gen = llm.generate_draft(system, s.text, case["star_rating"])
        if gen.output is None:
            rows.append((case["id"], "refused", 0, 0))
            continue
        check = guardrails.check_reply(gen.output.reply, set(s.mapping), CONTEXT)
        passed += check.passed
        latencies.append(gen.latency_ms)
        reply = s.restore(gen.output.reply)
        sc = scorer.score(case["reference"], reply)
        rows.append(
            (
                case["id"],
                ",".join(check.flags) or "ok",
                sc["rouge1"].fmeasure,
                sc["rougeL"].fmeasure,
            )
        )
        print(f"\n[{case['id']}] {reply}")

    print("\nid            flags                  R1     RL")
    for rid, flags, r1, rl in rows:
        print(f"{rid:<13} {flags:<22} {r1:.3f}  {rl:.3f}")
    if latencies:
        print(
            f"\nguardrail pass: {passed}/{len(latencies)}  median latency: {statistics.median(latencies)} ms"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
