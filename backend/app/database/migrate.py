"""Idempotent, backward-compatible database migration & West Godavari hospital seed.

Preserves ALL existing citizen, family, application, and medical records.
Only adds missing columns via ALTER TABLE and inserts missing West Godavari
government health facilities into authorized_hospitals (target: 45 facilities).
"""
from sqlalchemy import text
from app.data.west_godavari import AUTHORIZED_HOSPITALS
from app.database.session import Base, SessionLocal, engine
from app.models import AuthorizedHospital, Family, FamilyMember, MedicalCondition, SyntheticMedicalCertificate
from app.services.budget_sync import sync_budget_totals


def _existing_columns(conn, table_name: str) -> set[str]:
    if engine.dialect.name == "sqlite":
        rows = conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
        return {r[1] for r in rows}
    rows = conn.execute(
        text(
            "SELECT column_name FROM information_schema.columns WHERE table_name = :t"
        ),
        {"t": table_name},
    ).fetchall()
    return {r[0] for r in rows}


def _add_column_if_missing(conn, table: str, col: str, ddl_type: str):
    if col not in _existing_columns(conn, table):
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl_type}"))


def run_migrations():
    """Apply safe additive migrations and backfill West Godavari hospitals."""
    Base.metadata.create_all(bind=engine)

    with engine.begin() as conn:
        # 1. User preferred_language for bilingual NayanaBot persistence
        _add_column_if_missing(conn, "users", "preferred_language", "VARCHAR(16) NOT NULL DEFAULT 'en'")

        # 2. Expand authorized_hospitals for cascading filters
        _add_column_if_missing(conn, "authorized_hospitals", "facility_category", "VARCHAR(32) NOT NULL DEFAULT 'PHC'")
        _add_column_if_missing(conn, "authorized_hospitals", "state", "VARCHAR(80) NOT NULL DEFAULT 'Andhra Pradesh'")
        _add_column_if_missing(conn, "authorized_hospitals", "district", "VARCHAR(80) NOT NULL DEFAULT 'West Godavari'")
        _add_column_if_missing(conn, "authorized_hospitals", "location", "VARCHAR(120)")
        _add_column_if_missing(conn, "authorized_hospitals", "ownership_type", "VARCHAR(32) NOT NULL DEFAULT 'government'")
        _add_column_if_missing(conn, "authorized_hospitals", "is_synthetic", "BOOLEAN NOT NULL DEFAULT 0")

        # 3. Link medical_conditions to family_members, authorized_hospitals, documents & officer verification
        _add_column_if_missing(conn, "medical_conditions", "family_member_id", "INTEGER")
        _add_column_if_missing(conn, "medical_conditions", "hospital_id", "INTEGER")
        _add_column_if_missing(conn, "medical_conditions", "document_id", "INTEGER")
        _add_column_if_missing(conn, "medical_conditions", "certificate_uploaded_at", "DATETIME")
        _add_column_if_missing(conn, "medical_conditions", "verified_by", "INTEGER")
        _add_column_if_missing(conn, "medical_conditions", "verified_at", "DATETIME")

    db = SessionLocal()
    try:
        # Upsert/enrich all 45 West Godavari government health facilities
        inserted = 0
        updated = 0
        for h in AUTHORIZED_HOSPITALS:
            existing = db.query(AuthorizedHospital).filter(AuthorizedHospital.code == h["code"]).first()
            if existing:
                existing.facility_category = h.get("facility_category", existing.facility_category or "PHC")
                existing.state = h.get("state", "Andhra Pradesh")
                existing.district = h.get("district", "West Godavari")
                existing.location = h.get("location", h["mandal"])
                existing.ownership_type = h.get("ownership_type", "government")
                existing.is_synthetic = bool(h.get("is_synthetic", False))
                existing.is_active = True
                updated += 1
            else:
                db.add(
                    AuthorizedHospital(
                        code=h["code"],
                        name=h["name"],
                        facility_type=h["facility_type"],
                        facility_category=h.get("facility_category", "PHC"),
                        state=h.get("state", "Andhra Pradesh"),
                        district=h.get("district", "West Godavari"),
                        mandal=h["mandal"],
                        location=h.get("location", h["mandal"]),
                        ownership_type=h.get("ownership_type", "government"),
                        address=h["address"],
                        authority=h["authority"],
                        is_synthetic=bool(h.get("is_synthetic", False)),
                        is_active=True,
                    )
                )
                inserted += 1
        db.commit()

        # Backfill hospital_id and family_member_id on existing medical_conditions safely
        all_hospitals = db.query(AuthorizedHospital).all()
        backfilled_hosp = 0
        backfilled_mem = 0
        for mc in db.query(MedicalCondition).all():
            if not mc.hospital_id and mc.hospital_name:
                needle = mc.hospital_name.strip().lower().replace("government ", "").replace("community health centre (chc), ", "chc ")
                match = next(
                    (
                        hp for hp in all_hospitals
                        if hp.name.lower() in mc.hospital_name.lower()
                        or needle in hp.name.lower()
                        or (hp.mandal.lower() in needle and hp.facility_category in ("DH", "AH", "CHC"))
                    ),
                    None,
                )
                if match:
                    mc.hospital_id = match.id
                    mc.is_authorized_govt_hospital = True
                    backfilled_hosp += 1

            if not mc.family_member_id and mc.member_name:
                mem = (
                    db.query(FamilyMember)
                    .filter(
                        FamilyMember.family_id == mc.family_id,
                        FamilyMember.name == mc.member_name,
                    )
                    .first()
                )
                if not mem:
                    mem = db.query(FamilyMember).filter(FamilyMember.family_id == mc.family_id).first()
                if mem:
                    mc.family_member_id = mem.id
                    backfilled_mem += 1

        db.commit()

        # Seed clearly labelled fictional synthetic_medical_certificates for Demo Database Verification
        demo_certs_seed = [
            # Dynamic match test records aligned with first few existing applicants' names/certs
            ("MED-DEMO-1001", "Padma Chowdary", "District Hospital, Tanuku", "Dr. Srinivas Rao K.", "2026-08-14", "Chronic Illness Certificate", "Nephrology / Dialysis", "Active"),
            ("MED-DEMO-1002", "Sujatha Koppula", "Area Hospital, Palakollu", "Dr. Kavitha Devi M.", "2026-07-02", "Ongoing Treatment Certificate", "Endocrinology / Diabetes", "Active"),
            ("MED-DEMO-1003", "Rajesh Murthy", "District Hospital, Tanuku", "Dr. Venkata Prasad B.", "2026-06-21", "Specialist Follow-up Certificate", "Oncology Support", "Active"),
            ("MED-DEMO-1004", "Wrong Person Name", "Area Hospital, Bhimavaram", "Dr. Ramesh Babu P.", "2026-05-19", "Cardiac Care Certificate", "Cardiology", "Active"),
            ("MED-DEMO-1005", "Nageswara Raju", "CHC Achanta", "Dr. Anitha Varma G.", "2026-09-05", "Outpatient Medical Certificate", "General Medicine", "Active"),
            ("MED-DEMO-1006", "Murali Rao", "District Hospital, Tanuku", "Dr. Subbarao N.", "2026-04-12", "Rehabilitation Certificate", "Orthopaedics", "Active"),
            ("MED-DEMO-1007", "Swapna Chowdary", "Area Hospital, Bhimavaram", "Dr. Deepthi Reddy S.", "2026-08-29", "Chronic Illness Certificate", "Neurology / Diabetes", "Active"),
            ("MED-DEMO-1008", "Mismatch Demo Patient", "Area Hospital, Tadepalligudem", "Dr. Harish Kumar T.", "2025-11-10", "Medical Expenditure Certificate", "General Medicine", "Expired"),
            ("MED-DEMO-1009", "Revoked Demo Patient", "Area Hospital, Narsapuram", "Dr. Sarada Devi L.", "2026-01-15", "Treatment Verification Certificate", "Cardiology", "Revoked"),
            ("MED-DEMO-1010", "Lakshmi Reddy", "CHC Akividu", "Dr. Prasad Naidu V.", "2026-09-18", "Chronic Care Certificate", "Pulmonology", "Active"),
            ("MED-DEMO-1011", "Suresh Varma", "CHC Penugonda", "Dr. Jyothi Rani K.", "2026-07-27", "Specialist Medical Certificate", "Orthopaedics", "Active"),
            ("MED-DEMO-1012", "Kiran Goud", "Area Hospital, Bhimavaram", "Dr. Murali Krishna R.", "2026-10-03", "Ongoing Medication Certificate", "Cardiology", "Active"),
        ]
        demo_inserted = 0
        # Also mirror existing seeded medical_conditions certificate numbers (excluding deliberately mismatched ones) as fictional demo rows so matching & mismatching both work immediately
        for cnum, pname, hname, dname, idate, ctype, mcat, rstat in demo_certs_seed:
            if not db.query(SyntheticMedicalCertificate).filter(SyntheticMedicalCertificate.certificate_number == cnum).first():
                db.add(SyntheticMedicalCertificate(
                    certificate_number=cnum,
                    patient_name=pname,
                    hospital_name=hname,
                    doctor_name=dname,
                    issue_date=idate,
                    certificate_type=ctype,
                    medical_documentation_category=mcat,
                    record_status=rstat,
                    is_synthetic_demo=True,
                ))
                demo_inserted += 1

        # Add demo lookup rows for first 12 existing medical_conditions so officers see real Matched + Mismatch + Not Found scenarios
        existing_mcs = db.query(MedicalCondition).order_by(MedicalCondition.id).limit(14).all()
        for idx, mc in enumerate(existing_mcs):
            cnum = (mc.certificate_number or "").strip().upper()
            if not cnum or db.query(SyntheticMedicalCertificate).filter(SyntheticMedicalCertificate.certificate_number == cnum).first():
                continue
            if idx in (3, 7):
                # Deliberate name mismatch test case
                pname = f"Different Patient #{idx + 1} (Synthetic)"
            elif idx in (10, 11):
                # Leave absent to demonstrate "Certificate Number Not Found"
                continue
            else:
                pname = mc.member_name
            db.add(SyntheticMedicalCertificate(
                certificate_number=cnum,
                patient_name=pname,
                hospital_name=mc.hospital_name or "District Hospital, Tanuku",
                doctor_name=["Dr. Srinivas Rao K.", "Dr. Kavitha Devi M.", "Dr. Venkata Prasad B.", "Dr. Anitha Varma G."][idx % 4],
                issue_date=f"2026-0{1 + (idx % 9)}-{10 + (idx % 18):02d}",
                certificate_type="Chronic Illness Certificate" if mc.long_term_required else "General Medical Certificate",
                medical_documentation_category=mc.condition_name,
                record_status="Active",
                is_synthetic_demo=True,
            ))
            demo_inserted += 1

        db.commit()
        budget_snap = sync_budget_totals(db, "West Godavari")
        db.commit()
        total_hosp = db.query(AuthorizedHospital).count()
        total_demo_certs = db.query(SyntheticMedicalCertificate).count()
        print(
            f"[migrate] Complete: hospitals={total_hosp} (+{inserted} inserted, {updated} enriched), "
            f"synthetic_medical_certificates={total_demo_certs} (+{demo_inserted} inserted), "
            f"budget_sync=committed INR {budget_snap['district_committed_budget']:,.0f} / {budget_snap['district_total_budget']:,.0f}, "
            f"medical backfills: hospital_id={backfilled_hosp}, family_member_id={backfilled_mem}"
        )
    finally:
        db.close()


if __name__ == "__main__":
    run_migrations()
