"""Unit tests for the unified Job Search Workspace upgrades (fictional Alex Example / Northwind fixtures only)."""
from __future__ import annotations

import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import atlas  # noqa: E402
import compile_toml  # noqa: E402
import cover_letter  # noqa: E402
import dashboard  # noqa: E402
import docx_export  # noqa: E402
import dojo  # noqa: E402
import lesson_deck  # noqa: E402
import prep_brief  # noqa: E402
import privacy_check  # noqa: E402
import resume_check  # noqa: E402
import retro_engine  # noqa: E402
import sponsorship  # noqa: E402
import study_hub  # noqa: E402
import sync_bridge  # noqa: E402
import workday_answers  # noqa: E402
import workspace  # noqa: E402


class TestUnifiedUpgrades(unittest.TestCase):
    def test_workspace_doctor_init_privacy_and_router(self) -> None:
        doc = workspace.run_doctor(ROOT)
        self.assertIn("checks", doc)
        self.assertTrue(any(c["name"].startswith("Python") and c["ok"] for c in doc["checks"]))

        with tempfile.TemporaryDirectory() as td:
            p = workspace.init_privacy_terms(["Alex Example", "Northwind Logistics"], root=Path(td))
            txt = p.read_text(encoding="utf-8")
            self.assertIn("Alex Example", txt)
            self.assertIn("Northwind Logistics", txt)

        r1 = workspace.route_task("check visa sponsorship and permit gates")
        self.assertIn("Sponsorship", r1["area"])
        r2 = workspace.route_task("drill me in the dojo for system design")
        self.assertIn("Dojo", r2["area"])

    def test_sync_bridge_envelopes_and_hard_guards(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            inbox = Path(td) / "sync-inbox"
            # Valid fact-update
            staged = sync_bridge.draft_envelope(
                "fact-update",
                "confirm-scale",
                "Confirm Northwind Throughput",
                "Candidate confirmed 180K daily transactions at Northwind Logistics.",
                ids=["core:F-001"],
                inbox_root=inbox,
            )
            self.assertTrue(staged.exists())
            pushed = sync_bridge.push_staged(inbox_root=inbox)
            self.assertEqual(len(pushed["pushed"]), 1)
            self.assertEqual(pushed["errors"], [])

            # Reverse-direction pull & archive
            pulled = sync_bridge.pull_inbound(inbox_root=inbox, peer_from="agent-a", peer_to="agent-b")
            self.assertEqual(len(pulled["pending"]), 1)
            archived = sync_bridge.archive_inbound(pulled["pending"][0]["filename"], inbox_root=inbox, peer_from="agent-a", peer_to="agent-b")
            self.assertTrue(archived.exists())

            # Hard guard 1: [RETRO-ARCH] contamination blocked on fact-update
            with self.assertRaises(ValueError):
                sync_bridge.draft_envelope(
                    "fact-update",
                    "bad-leak",
                    "Illegal Leak",
                    "Added [RETRO-ARCH] Kubernetes migration bullet.",
                    ids=["core:F-002"],
                    inbox_root=inbox,
                )

            # Hard guard 2: unnamespaced ID rejected
            with self.assertRaises(ValueError):
                sync_bridge.draft_envelope(
                    "prep-signal",
                    "bad-id",
                    "Missing Namespace",
                    "Asked about Redis eviction.",
                    ids=["Q-01"],
                    inbox_root=inbox,
                )

            # Hard guard 3: API secret token blocked
            fake_tok = "sk-ant-" + "1234567890abcdefghijklmnop"
            with self.assertRaises(ValueError):
                sync_bridge.draft_envelope(
                    "prep-signal",
                    "secret-leak",
                    "Token Leak",
                    f"Token {fake_tok} leaked",
                    ids=["dojo:Q-02"],
                    inbox_root=inbox,
                )

            # Lab graduation envelope
            lab_p = sync_bridge.graduate_lab(
                "k8s-order-twin",
                commit_sha="abcdef1234567890",
                repo_url="https://github.com/alex-example/k8s-order-twin",
                skills=["Kubernetes", "Helm"],
                closes_debt=["DEBT-01"],
                inbox_root=inbox,
            )
            self.assertTrue(lab_p.exists())
            self.assertIn("abcdef1234567890", lab_p.read_text(encoding="utf-8"))

    def test_templates_docx_parser_and_overfull_parser(self) -> None:
        for tpl in ("harvard-serif", "executive-slate", "jake-classic", "deedy"):
            tex_p = ROOT / "templates" / "resume" / tpl / "resume.tex"
            self.assertTrue(tex_p.exists(), f"Missing sample resume.tex for {tpl}")
            model = docx_export.parse_tex_to_model(tex_p)
            self.assertEqual(model["name"], "Alex Example")
            self.assertGreaterEqual(len(model["experience"]), 1)
            self.assertGreaterEqual(len(model["skills"]), 1)

        sample_log = (
            "Overfull \\hbox (6.42pt too wide) in paragraph at lines 45--46\n"
            "Overfull \\hbox (0.8pt too wide) in paragraph at lines 50--51\n"
        )
        with tempfile.TemporaryDirectory() as td:
            lp = Path(td) / "resume.log"
            lp.write_text(sample_log, encoding="utf-8")
            hits = resume_check.parse_overfull_log(lp)
            self.assertTrue(any("6.42" in str(h) for h in hits))

    def test_compile_toml_lane_guards_and_defense_packet(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            src_dir = Path(td) / "source"
            src_dir.mkdir()
            shutil.copy2(ROOT / "templates" / "profile.example.toml", src_dir / "profile.toml")
            shutil.copy2(ROOT / "templates" / "projects.example.toml", src_dir / "projects.toml")
            shutil.copy2(ROOT / "templates" / "bullets.example.toml", src_dir / "bullets.toml")

            # Lane 1 (verified) MUST block explicitly requested [RETRO-ARCH] bullet
            with self.assertRaises(ValueError):
                compile_toml.resolve_toml_model(src_dir, lane="verified", bullet_ids=["NW-TRACKING", "NW-KAFKA-RETRO"])

            # Lane 2B (sandbox-architect) allows it and Defense Packet records it
            model = compile_toml.resolve_toml_model(src_dir, lane="sandbox-architect", bullet_ids=["NW-TRACKING", "NW-KAFKA-RETRO"])
            self.assertEqual(model["lane"], "sandbox-architect")
            dp_path = Path(td) / "out" / "defense-packet.md"
            retro_engine.generate_defense_packet("northwind-stretch", model, dp_path)
            dp_txt = dp_path.read_text(encoding="utf-8")
            self.assertIn("NW-KAFKA-RETRO", dp_txt)
            self.assertIn("[RETRO-ARCH]", dp_txt)

    def test_cover_letter_scaffold_audit_and_build(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            app_dir = Path(td) / "northwind_senior-backend"
            toml_p = cover_letter.scaffold_cover_toml(app_dir, company="Northwind Logistics", role="Senior Backend Engineer")
            self.assertTrue(toml_p.exists())
            res = cover_letter.build_cover(app_dir, compile_pdf=False)
            self.assertTrue((app_dir / "cover-check.md").exists())
            self.assertIn("words", res["audit"])

            bad_audit = cover_letter.audit_cover({
                "paragraphs": ["We should delve into this landscape \u2014 it is not just fast, it is transformative." * 15]
            })
            self.assertFalse(bad_audit["ok"])
            self.assertGreater(bad_audit["em_dashes"], 0)
            self.assertIn("delve", bad_audit["tells"])

    def test_retro_engine_scaffolds(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            r_p = retro_engine.scaffold_retro("k8s-northwind", tech="Kubernetes", anchor="Northwind Logistics", root=Path(td))
            s_p = retro_engine.scaffold_scenario("payments-idempotency", domain="Payments Ledger", root=Path(td))
            self.assertTrue(r_p.exists())
            self.assertTrue((Path(td) / "04-playbooks" / "retro-arch" / "manifests" / "k8s-northwind").is_dir())
            self.assertTrue(s_p.exists())
            listed = retro_engine.list_playbooks(root=Path(td))
            self.assertIn("k8s-northwind.md", listed["retro_arch"])
            self.assertIn("payments-idempotency.md", listed["scenarios"])

    def test_lesson_deck_pure_python_all_12_decks(self) -> None:
        all_decks = lesson_deck.decks()
        self.assertEqual(len(all_decks), 12)
        for name in all_decks:
            src = (ROOT / "study" / "lessons" / name / "deck.js").read_text(encoding="utf-8")
            data = lesson_deck.parse_deck_js(src)
            res = lesson_deck.validate_deck(data)
            self.assertEqual(res["errors"], [], f"Deck {name} failed pure-Python validation: {res['errors']}")

    def test_dojo_sm2_cases_practice_war_rooms_and_interviews(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            db = Path(td) / "workspace.db"
            inserted, total = dojo.seed_cards(db_path=db)
            self.assertGreaterEqual(inserted, 8)
            self.assertGreaterEqual(total, 8)
            imp = dojo.import_sd_cards(db_path=db, root=ROOT)
            self.assertGreaterEqual(imp["inserted"], 100)

            due = dojo.get_due_cards(limit=3, db_path=db)
            self.assertEqual(len(due), 3)
            rev = dojo.log_review(due[0]["card_id"], score=5, notes="Clean recall", db_path=db)
            self.assertGreaterEqual(rev["interval_days"], 1)

            cases = dojo.load_sd_cases(ROOT)
            self.assertGreaterEqual(len(cases), 11)
            clog = dojo.log_sd_case(cases[0]["id"], score=86, notes="Strong capacity math", db_path=db, root=ROOT)
            self.assertTrue(clog["passed"])

            pqs = dojo.load_practice_questions(ROOT)
            self.assertGreaterEqual(len(pqs), 150)
            self.assertTrue(all(q["practice_only"] for q in pqs))

            for i in range(1, 6):
                wr = dojo.get_war_room(i, root=ROOT)
                self.assertIn(f"## War Room {i}", wr)

            rec = dojo.record_real_interview("Northwind Logistics", "tech", "How do you prevent duplicate webhook charges?", ["dist-idem"], db_path=db)
            self.assertEqual(rec["company"], "Northwind Logistics")

            st = dojo.dojo_status(db_path=db)
            self.assertGreaterEqual(st["total"], 110)
            self.assertGreaterEqual(st["sd_cases_logged"], 1)
            snap_p = dojo.export_snapshot(db_path=db)
            self.assertTrue(snap_p.exists())

    def test_study_hub_matching_and_not_covered(self) -> None:
        plan = study_hub.build_plan("We need Java, Spring Boot, PostgreSQL, Kubernetes, Kafka, Rust, and Elixir.", label="northwind", root=ROOT)
        deck_names = [d["name"] for d in plan["decks"]]
        self.assertIn("java-core", deck_names)
        self.assertIn("spring", deck_names)
        self.assertIn("cloud", deck_names)
        self.assertIn("Rust", plan["not_covered"])
        self.assertIn("Elixir", plan["not_covered"])

    def test_prep_brief_consistency_and_divergence_overlap(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            rt = Path(td)
            (rt / "01-career-facts").mkdir(parents=True)
            (rt / "01-career-facts" / "fact-ledger.md").write_text(
                "### F-001 · Daily Throughput\n- **Status:** confirmed\n\n"
                "### F-002 · Peak Latency SLA\n- **Status:** open\n",
                encoding="utf-8",
            )
            (rt / "05-upskilling").mkdir(parents=True)
            (rt / "05-upskilling" / "divergence.json").write_text(
                json.dumps([{"id": "D-01", "skill": "Kubernetes", "app": "northwind_backend", "status": "open", "prep": "Review HPA"}]),
                encoding="utf-8",
            )
            app_dir = rt / "03-applications" / "northwind_backend"
            app_dir.mkdir(parents=True)
            (app_dir / "posting.md").write_text("Senior Java Spring Boot Kubernetes Engineer at Northwind Logistics.", encoding="utf-8")
            (app_dir / "defense-packet.md").write_text("# Defense Packet\n", encoding="utf-8")

            brief = prep_brief.build_brief(app_dir, stage="tech", root=rt)
            self.assertTrue(brief["defense_packet_exists"])
            self.assertEqual(len(brief["divergence_overlap"]), 1)
            self.assertEqual(len(brief["open_fact_caveats"]), 1)
            md = prep_brief.render_brief_md(brief)
            self.assertIn("Consistency Brief", md)
            self.assertIn("F-002", md)

    def test_workday_answers_owner_lock_lane2b_guard_and_pdf_audit(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            prof = json.loads((ROOT / "templates" / "application-profile.example.json").read_text(encoding="utf-8"))
            prof["employers"][0]["certified_summary"] += " [RETRO-ARCH] Migrated cluster to EKS."
            prof_p = Path(td) / "application-profile.json"
            prof_p.write_text(json.dumps(prof), encoding="utf-8")

            app_dir = Path(td) / "northwind_senior-backend"
            app_dir.mkdir()
            (app_dir / "posting.md").write_text("Senior Backend Engineer at Northwind Logistics.", encoding="utf-8")
            (app_dir / "fit-analysis.md").write_text("# Fit Analysis\n## Cannot claim\n- None\n", encoding="utf-8")
            (app_dir / "resume-check.md").write_text("# Resume Check\nPASS\n", encoding="utf-8")

            # Build a clean synthetic PDF via PyMuPDF to test metadata hygiene audit
            try:
                import pymupdf as fitz
                doc = fitz.open()
                pg = doc.new_page()
                pg.insert_text((72, 72), "Alex Example\nSenior Software Engineer at Northwind Logistics.\n" + ("Java Spring Boot PostgreSQL Redis. " * 12))
                doc.set_metadata({"title": "Alex Example Resume", "author": "Alex Example"})
                doc.save(str(app_dir / "resume.pdf"))
                doc.close()

                bad_pdf = Path(td) / "leaked.pdf"
                doc2 = fitz.open()
                pg2 = doc2.new_page()
                pg2.insert_text((72, 72), "Alex Example [RETRO-ARCH] draft text " * 10)
                doc2.set_metadata({"title": "sandbox draft", "creator": "C:\\Users\\" + "someone\\secret"})
                doc2.save(str(bad_pdf))
                doc2.close()

                clean_audit = workday_answers.audit_pdf_metadata(app_dir / "resume.pdf")
                self.assertTrue(clean_audit["ok"], clean_audit["issues"])
                bad_audit = workday_answers.audit_pdf_metadata(bad_pdf)
                self.assertFalse(bad_audit["ok"])
                self.assertGreaterEqual(len(bad_audit["issues"]), 2)
            except ImportError:
                pass

            res = workday_answers.run_build(app_dir, prof_p, explicit_lane="sandbox-architect")
            payload = json.loads(Path(res["answers_json"]).read_text(encoding="utf-8"))
            self.assertEqual(len(payload["sections"]), 5)
            self.assertGreaterEqual(len(payload["lane2b_guard_warnings"]), 2)
            # Non-[PROD] sentence must be stripped from certified Workday My Experience
            exp0 = payload["sections"][1]["work_experience"][0]["summary"]
            self.assertNotIn("RETRO-ARCH", exp0)
            self.assertNotIn("EKS", exp0)
            # Legal questions must be locked to owner="user" and autofill=False
            q_map = {q["id"]: q for q in payload["sections"][2]["questions"]}
            self.assertEqual(q_map["authorized_to_work"]["owner"], "user")
            self.assertFalse(q_map["authorized_to_work"]["autofill"])
            self.assertEqual(q_map["require_sponsorship"]["owner"], "user")
            self.assertFalse(q_map["require_sponsorship"]["autofill"])
            self.assertTrue(Path(res["paste_md"]).exists())
            self.assertTrue(Path(res["preflight_md"]).exists())

    def test_sponsorship_lookup_gates_bare_trap_quarantine_and_cache(self) -> None:
        reg = sponsorship.load_sponsor_registry(ROOT / "templates" / "sponsors.example.json")
        hit = sponsorship.lookup_sponsor("Northwind Logistics Inc.", reg)
        self.assertTrue(hit["matched"])
        self.assertEqual(hit["signal"], "SPONSOR-VERIFIED")

        # Explicit FAIL
        ev_fail = sponsorship.evaluate_posting("Contoso", "Candidates must be citizens only. No visa sponsorship available.", registry=reg)
        self.assertEqual(ev_fail["permit_gate"], "FAIL")

        # Bare-eligibility trap -> FLAG
        ev_bare = sponsorship.evaluate_posting("Unknown Startup", "Candidates must be legally authorized to work in Example Country.", registry=reg)
        self.assertEqual(ev_bare["permit_gate"], "FLAG")
        self.assertTrue(ev_bare["bare_eligibility_trap"])

        # Uncertified language exemption quarantine -> FLAG, cleared once language_certified=True
        ev_q = sponsorship.evaluate_posting("Northwind", "Bilingual French required for Francophone Mobility C16 exemption.", registry=reg, language_certified=False)
        self.assertTrue(ev_q["quarantined"])
        self.assertEqual(ev_q["permit_gate"], "FLAG")
        ev_ok = sponsorship.evaluate_posting("Northwind", "Bilingual French required for Francophone Mobility C16 exemption.", registry=reg, language_certified=True)
        self.assertFalse(ev_ok["quarantined"])
        self.assertEqual(ev_ok["permit_gate"], "PASS")

        # Excluded region -> FAIL
        ev_reg = sponsorship.evaluate_posting("Northwind", "Backend Engineer", registry=reg, location="Excluded Province", excluded_regions=["Excluded Province"])
        self.assertEqual(ev_reg["permit_gate"], "FAIL")

        # Suspect host detection
        hc_bad = sponsorship.check_source_host("https://random-aggregator-redirect.biz/job/123", "Northwind")
        self.assertFalse(hc_bad["trusted"])
        hc_ok = sponsorship.check_source_host("https://boards.greenhouse.io/northwind/jobs/123", "Northwind")
        self.assertTrue(hc_ok["trusted"])

        # Override & 30-day cache
        with tempfile.TemporaryDirectory() as td:
            ov_p = Path(td) / "gate-overrides.toml"
            sponsorship.save_override(ov_p, "pk-northwind-1", "PASS", "Recruiter confirmed permit transfer")
            ovs = sponsorship.load_overrides(ov_p)
            ev_ov = sponsorship.evaluate_posting("Unknown Co", "Silent posting", posting_key="pk-northwind-1", overrides=ovs)
            self.assertEqual(ev_ov["permit_gate"], "PASS")

            db_p = Path(td) / "workspace.db"
            d1 = sponsorship.get_company_research("Northwind Logistics", country="ex", registry_path=ROOT / "templates" / "sponsors.example.json", db_path=db_p)
            self.assertFalse(d1["cache_hit"])
            self.assertEqual(d1["sponsor_status"], "SPONSOR-VERIFIED")
            d2 = sponsorship.get_company_research("Northwind Logistics", country="ex", registry_path=ROOT / "templates" / "sponsors.example.json", db_path=db_p)
            self.assertTrue(d2["cache_hit"])

    def test_atlas_zero_loose_ends_and_dashboard_html(self) -> None:
        chk = atlas.check_atlas()
        self.assertTrue(chk["ok"], chk["issues"])
        self.assertGreaterEqual(chk["tools_total"], 35)
        self.assertEqual(chk["decks_total"], 12)
        self.assertGreaterEqual(chk["cascades_total"], 12)
        self.assertGreaterEqual(chk["intents_total"], 25)
        self.assertGreater(len(atlas.build_ast_call_graph()), 0)

        with tempfile.TemporaryDirectory() as td:
            out_html = Path(td) / "dashboard.html"
            db_p = Path(td) / "workspace.db"
            res = dashboard.generate_dashboard(out_path=out_html, db_path=db_p)
            self.assertTrue(out_html.exists())
            self.assertTrue(res["atlas_ok"])
            content = out_html.read_text(encoding="utf-8")
            self.assertIn("Offline System Atlas", content)
            self.assertIn("12 Offline Zero-Node Lesson Decks", content)
            self.assertNotIn("claude.ai/artifact", content)

    def test_privacy_check_guards(self) -> None:
        tok = "sk-ant-" + "1234567890abcdefghijklmnop"
        url = "https://claude.ai/" + "artifact/abc-123"
        pth = "C:\\Users\\" + "someone\\docs"
        self.assertIsNotNone(privacy_check.SECRET_TOKEN.search(tok))
        self.assertIsNotNone(privacy_check.FROZEN_CLAUDE_ARTIFACT.search(url))
        self.assertIsNotNone(privacy_check.USER_HOME_PATH.search(pth))


if __name__ == "__main__":
    unittest.main()
