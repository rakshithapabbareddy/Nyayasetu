"""End-to-end automated verification for all 3 upgraded tasks:
1. Bilingual NayanaBot (Telugu, English, Telgish, auto-detect, manual override, persistence, history)
2. Mandatory Ration Card validation + optional Income Certificate + invalid upload rejection + Reference ID login + zero data loss
3. West Godavari 45-hospital directory cascading filters + saved family members linking + duplicate cert rejection + officer verification queue & audit trail
"""
import io
import sqlite3
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def run_all():
    results = []

    def record(name, passed, detail=""):
        results.append((name, passed, detail))
        tag = "PASS" if passed else "FAIL"
        print(f"[{tag}] {name}: {detail}")

    # ==========================================================
    # PART 1: NayanaBot Bilingual Telugu / English / Telgish
    # ==========================================================
    # Login as demo citizen (using Person ID / Reference Number too!)
    r_cit = client.post("/api/auth/citizen/login", json={"identifier": "PER-WG-00001", "password": "Citizen@123"})
    record("Citizen login with Reference/Person ID (PER-WG-00001)", r_cit.status_code == 200, f"HTTP {r_cit.status_code}")
    cit_tok = r_cit.json()["access_token"]
    cit_hdr = {"Authorization": f"Bearer {cit_tok}"}

    # Telugu manual mode test
    r_te1 = client.post("/api/assistant/chat", json={"message": "నేను సబ్సిడీకి అర్హుడినా?", "language": "te"}, headers=cit_hdr)
    te1_data = r_te1.json()
    has_telugu = any("\u0C00" <= ch <= "\u0C7F" for ch in te1_data["reply"])
    record("NayanaBot TEST 1 (Telugu eligibility)", r_te1.status_code == 200 and te1_data["language"] == "te" and has_telugu, te1_data["reply"][:90])

    # English manual mode test
    r_en = client.post("/api/assistant/chat", json={"message": "How do I register my ration card?", "language": "en"}, headers=cit_hdr)
    en_data = r_en.json()
    record("NayanaBot TEST 2 (English ration card)", r_en.status_code == 200 and en_data["language"] == "en" and "Ration Card" in en_data["reply"], en_data["reply"][:90])

    # Mixed Telgish auto-detect test
    r_mix = client.post("/api/assistant/chat", json={"message": "నా subsidy application status ఎలా check చేయాలి?", "language": "auto"}, headers=cit_hdr)
    mix_data = r_mix.json()
    mix_has_te = any("\u0C00" <= ch <= "\u0C7F" for ch in mix_data["reply"])
    record("NayanaBot TEST 3 (Telgish auto-detect)", r_mix.status_code == 200 and mix_data["detected_language"] in ("te", "te-en") and mix_has_te, f"detected={mix_data['detected_language']}, reply={mix_data['reply'][:70]}")

    # Manual override respected (Telugu question while English explicitly selected)
    r_ovr = client.post("/api/assistant/chat", json={"message": "నా రేషన్ కార్డు నంబర్ ఎలా వెరిఫై చేయాలి?", "language": "en"}, headers=cit_hdr)
    ovr_data = r_ovr.json()
    record("NayanaBot manual override (EN respected)", r_ovr.status_code == 200 and ovr_data["language"] == "en", f"selected=en, returned={ovr_data['language']}")

    # Auto-detect English question
    r_auto_en = client.post("/api/assistant/chat", json={"message": "How can I check my subsidy eligibility?", "language": "auto"}, headers=cit_hdr)
    record("NayanaBot auto-detect English", r_auto_en.status_code == 200 and r_auto_en.json()["language"] == "en", f"detected={r_auto_en.json()['detected_language']}")

    # Language preference persistence via DB
    r_lang_save = client.put("/api/auth/language", json={"language": "te"}, headers=cit_hdr)
    r_me = client.get("/api/auth/me", headers=cit_hdr)
    record("NayanaBot TEST 4 (Language persistence)", r_lang_save.status_code == 200 and r_me.json()["preferred_language"] == "te", f"persisted={r_me.json()['preferred_language']}")
    # Reset back to 'en' cleanly
    client.put("/api/auth/language", json={"language": "en"}, headers=cit_hdr)

    # 3 consecutive Telugu responses stay in Telugu
    qs = ["నేను సబ్సిడీకి అర్హుడినా?", "నా రేషన్ కార్డు నంబర్ ఎలా వెరిఫై చేయాలి?", "నా దరఖాస్తు స్థితిని ఎలా చూడాలి?"]
    all_te = True
    hist = []
    for q in qs:
        rr = client.post("/api/assistant/chat", json={"message": q, "language": "te", "history": hist}, headers=cit_hdr)
        d = rr.json()
        if d["language"] != "te" or not any("\u0C00" <= ch <= "\u0C7F" for ch in d["reply"]):
            all_te = False
        hist.append({"role": "user", "text": q})
        hist.append({"role": "assistant", "text": d["reply"]})
    record("NayanaBot TEST 5 (3 consecutive Telugu turns)", all_te, "All 3 responses stayed in Telugu")

    # ==========================================================
    # PART 2: Mandatory Ration Card & Optional Income Certificate
    # ==========================================================
    r_rc_empty = client.post("/api/families/validate-ration-card", json={"ration_card_number": ""}, headers=cit_hdr)
    record("Ration Card TEST 1 (empty rejected)", r_rc_empty.status_code == 400 and "mandatory" in r_rc_empty.json()["detail"].lower(), r_rc_empty.json()["detail"])

    r_rc_ws = client.post("/api/families/validate-ration-card", json={"ration_card_number": "   "}, headers=cit_hdr)
    record("Ration Card TEST 2 (whitespace rejected)", r_rc_ws.status_code == 400, r_rc_ws.json()["detail"])

    r_rc_ok = client.post("/api/families/validate-ration-card", json={"ration_card_number": "WAP-WG-2026-0001"}, headers=cit_hdr)
    record("Ration Card TEST 3 (valid accepted)", r_rc_ok.status_code == 200 and r_rc_ok.json()["valid"] is True, r_rc_ok.json()["ration_card_number"])

    # API direct bypass without ration card rejected
    r_api_bypass = client.post("/api/families", json={
        "head_name": "Bypass Test", "mandal": "Bhimavaram", "ration_card_number": "", "annual_income": 120000
    }, headers=cit_hdr)
    record("Ration Card TEST 8 (API create bypass blocked)", r_api_bypass.status_code == 400, r_api_bypass.json()["detail"])

    # Get demo citizen family (WG-FAM-0001) and verify optional Income Cert + NO Income Tax field
    fams = client.get("/api/families/me", headers=cit_hdr).json()
    fam = fams[0]
    has_tax_key = any("tax" in k.lower() for k in fam.keys())
    record("Income Tax Number absent from API response", not has_tax_key, f"keys_checked={len(fam.keys())}")

    # Invalid file upload rejected (.txt)
    r_bad_file = client.post(
        "/api/documents/upload",
        data={"family_id": str(fam["id"]), "doc_type": "income_certificate"},
        files={"file": ("evil.txt", b"not a pdf", "text/plain")},
        headers=cit_hdr,
    )
    record("Upload TEST 6 (invalid file rejected)", r_bad_file.status_code == 400, r_bad_file.json()["detail"])

    # Optional Income Certificate upload + delete round-trip (leaves DB clean)
    tiny_pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
    r_up = client.post(
        "/api/documents/upload",
        data={"family_id": str(fam["id"]), "doc_type": "income_certificate", "doc_number": "IC-TEST-OPT"},
        files={"file": ("opt_income.pdf", io.BytesIO(tiny_pdf), "application/pdf")},
        headers=cit_hdr,
    )
    up_ok = r_up.status_code == 201
    if up_ok:
        del_id = r_up.json()["id"]
        r_del = client.delete(f"/api/documents/{del_id}", headers=cit_hdr)
        up_ok = r_del.status_code == 200
    record("Optional Income Cert upload & remove", up_ok, f"upload={r_up.status_code}")

    # Verify updating family WITH valid ration card and EMPTY income_certificate_number succeeds!
    test_rc = fam["ration_card_number"] if (fam["ration_card_number"] or "").strip() else "WAP-WG-2026-0001"
    test_hospitals = client.get("/api/locations/hospitals?facility_type=DH").json()["hospitals"]
    dh_tanuku = test_hospitals[0]
    first_member = fam["members"][0] if fam["members"] else None
    r_put_ok = client.put(
        f"/api/families/{fam['id']}",
        json={
            "head_name": fam["head_name"],
            "head_age": fam["head_age"],
            "head_gender": fam["head_gender"],
            "mobile_number": fam["mobile_number"],
            "address": fam["address"],
            "mandal": fam["mandal"],
            "village_or_town": fam["village_or_town"],
            "pincode": fam["pincode"],
            "family_size": fam["family_size"],
            "annual_income": fam["annual_income"],
            "earning_members": fam["earning_members"],
            "dependents_count": fam["dependents_count"],
            "children_count": fam["children_count"],
            "elderly_dependents": fam["elderly_dependents"],
            "employment_status": fam["employment_status"],
            "occupation": fam["occupation"],
            "single_earner": fam["single_earner"],
            "significant_responsibilities": fam["significant_responsibilities"],
            "housing_condition": fam["housing_condition"],
            "sanitation_access": fam["sanitation_access"],
            "bank_account_linked": fam["bank_account_linked"],
            "existing_benefits": fam["existing_benefits"],
            "has_ration_card": True,
            "ration_card_type": fam["ration_card_type"] if fam["ration_card_type"] != "none" else "pink",
            "ration_card_number": test_rc,
            "income_certificate_number": None,
            "has_disability": fam["has_disability"],
            "disability_severity": fam["disability_severity"],
            "pwd_details": fam["pwd_details"],
            "has_medical_condition": True,
            "monthly_medical_expenses": fam["monthly_medical_expenses"] or 6500,
            "members": fam["members"],
            "medical_conditions": [
                {
                    "family_member_id": first_member["id"] if first_member else None,
                    "hospital_id": dh_tanuku["id"],
                    "member_name": first_member["name"] if first_member else fam["head_name"],
                    "condition_name": "Chronic Kidney Disease (Test Check)",
                    "treatment_ongoing": True,
                    "long_term_required": True,
                    "monthly_expense": 6500,
                    "hospital_name": dh_tanuku["name"],
                    "hospital_location": "Tanuku Town, West Godavari, AP",
                    "certificate_number": "MED-WG-TEST-0001",
                }
            ],
        },
        headers=cit_hdr,
    )
    put_body = r_put_ok.json() if r_put_ok.status_code == 200 else {}
    saved_mc = (put_body.get("medical_conditions") or [{}])[0] if r_put_ok.status_code == 200 else {}
    record(
        "Ration Card TEST 4/5 (RC valid + optional Income Cert NULL + Step 5 member/hospital/PENDING_VERIFICATION)",
        r_put_ok.status_code == 200
        and saved_mc.get("verification_status") == "PENDING_VERIFICATION"
        and saved_mc.get("hospital_id") == dh_tanuku["id"]
        and (first_member is None or saved_mc.get("family_member_id") == first_member["id"]),
        f"HTTP {r_put_ok.status_code}, status={saved_mc.get('verification_status')}, member_id={saved_mc.get('family_member_id')}, hosp_id={saved_mc.get('hospital_id')}",
    )

    # Confirm family_member_id foreign-family rejection
    r_bad_mem = client.put(
        f"/api/families/{fam['id']}",
        json={
            "head_name": fam["head_name"],
            "mandal": fam["mandal"],
            "ration_card_type": "pink",
            "ration_card_number": test_rc,
            "has_medical_condition": True,
            "medical_conditions": [
                {
                    "family_member_id": 999999,
                    "member_name": "Unrelated Stranger",
                    "condition_name": "Test Condition",
                }
            ],
        },
        headers=cit_hdr,
    )
    record("Step 5 unrelated family_member_id rejected", r_bad_mem.status_code == 400, r_bad_mem.json().get("detail", ""))

    # Re-confirm demo family cleanly so its assessment remains confirmed
    fam = client.get("/api/families/me", headers=cit_hdr).json()[0]
    client.post(f"/api/families/{fam['id']}/confirm", headers=cit_hdr)

    # ==========================================================
    # PART 3: Hospital Directory, Family Members & Medical Queue
    # ==========================================================
    r_hosp_all = client.get("/api/locations/hospitals")
    hdata = r_hosp_all.json()
    record("Hospital Directory count (>=45 facilities)", hdata["total_directory_count"] == 45, f"total={hdata['total_directory_count']}, confirmed={hdata['confirmed_secondary_count']}, phc_proto={hdata['prototype_phc_count']}")

    r_hosp_dh = client.get("/api/locations/hospitals?facility_type=DH")
    r_hosp_ah = client.get("/api/locations/hospitals?facility_type=AH")
    r_hosp_mnd = client.get("/api/locations/hospitals?mandal=Bhimavaram")
    r_hosp_srch = client.get("/api/locations/hospitals?search=Achanta")
    record(
        "Hospital cascading filters (DH/AH/Mandal/Search)",
        r_hosp_dh.json()["total_count"] == 1 and r_hosp_ah.json()["total_count"] == 4 and r_hosp_mnd.json()["total_count"] >= 4 and r_hosp_srch.json()["total_count"] >= 2,
        f"DH={r_hosp_dh.json()['total_count']}, AH={r_hosp_ah.json()['total_count']}, Bhimavaram={r_hosp_mnd.json()['total_count']}, Achanta={r_hosp_srch.json()['total_count']}",
    )

    # Saved family members endpoint
    r_mems = client.get(f"/api/families/{fam['id']}/members", headers=cit_hdr)
    record("Step 5 saved family members fetch", r_mems.status_code == 200 and len(r_mems.json()) >= 1, f"members={len(r_mems.json())}")

    # Check officer login & Medical Certificate Queue
    r_off = client.post("/api/auth/officer/login", json={"employee_id": "EMP-WGD-ADM-001", "password": "Admin@123"})
    off_tok = r_off.json()["access_token"]
    off_hdr = {"Authorization": f"Bearer {off_tok}"}

    r_mq = client.get("/api/medical/certificates", headers=off_hdr)
    mq = r_mq.json()
    record("Officer Medical Certificate Queue fetch", r_mq.status_code == 200 and mq["total"] >= 25, f"total={mq['total']}, counts={mq['counts']}")

    # Test DB integrity / zero data loss
    conn = sqlite3.connect(str(Path(__file__).resolve().parents[1] / "nyayasetu.db"))
    fam_cnt = conn.execute("SELECT COUNT(*) FROM families").fetchone()[0]
    mem_cnt = conn.execute("SELECT COUNT(*) FROM family_members").fetchone()[0]
    med_cnt = conn.execute("SELECT COUNT(*) FROM medical_conditions").fetchone()[0]
    hosp_cnt = conn.execute("SELECT COUNT(*) FROM authorized_hospitals").fetchone()[0]
    conn.close()
    record("Zero data loss check", fam_cnt >= 110 and mem_cnt >= 332 and med_cnt >= 45 and hosp_cnt == 45, f"families={fam_cnt}, members={mem_cnt}, medical={med_cnt}, hospitals={hosp_cnt}")

    # Test officer verify -> log roundtrip on first pending medical cert (then restore to PENDING_VERIFICATION)
    pending_mc = next((c for c in mq["certificates"] if c["verification_status"] == "PENDING_VERIFICATION"), None)
    if pending_mc:
        r_ver = client.put(f"/api/medical/certificates/{pending_mc['id']}/verify", json={"status": "VERIFIED", "remarks": "Automated check passed."}, headers=off_hdr)
        r_logs = client.get(f"/api/medical/certificates/{pending_mc['id']}/logs", headers=off_hdr)
        # Restore back to PENDING_VERIFICATION
        client.put(f"/api/medical/certificates/{pending_mc['id']}/verify", json={"status": "PENDING_VERIFICATION", "remarks": "Restored after automated test."}, headers=off_hdr)
        record("Officer verify + certificate_verification_logs", r_ver.status_code == 200 and len(r_logs.json()) >= 1, f"mc_id={pending_mc['id']}, logs={len(r_logs.json())}")

    # Also test duplicate medical cert number rejection across families
    dup_cert = pending_mc["certificate_number"] if pending_mc and pending_mc.get("certificate_number") else None
    if dup_cert and fam["medical_conditions"]:
        dup_test_fam = dict(fam)
        bad_med = dict(fam["medical_conditions"][0])
        bad_med["certificate_number"] = dup_cert
        if dup_cert not in [m.get("certificate_number") for m in fam["medical_conditions"]]:
            r_dup = client.put(f"/api/families/{fam['id']}", json={
                "head_name": fam["head_name"],
                "mandal": fam["mandal"],
                "ration_card_type": fam["ration_card_type"],
                "ration_card_number": fam["ration_card_number"],
                "has_medical_condition": True,
                "medical_conditions": [bad_med],
            }, headers=cit_hdr)
            record("Duplicate medical cert rejected across families", r_dup.status_code == 409, r_dup.json().get("detail", ""))

    # Summary
    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\nSUMMARY: {passed}/{total} checks PASSED")
    if passed != total:
        raise SystemExit(1)


if __name__ == "__main__":
    run_all()
